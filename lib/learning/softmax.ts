/** One example for the regression. Feature values must not be negative. */
export interface Example {
  /** The features that are present: [feature number, value]. */
  features: Array<[number, number]>;
  /** What each class scores before anything is learned. */
  prior: number[];
  label: number;
  weight: number;
}

/** Class scores: the prior plus what the features add. `weights` holds one row of class weights per feature. */
export function scores(weights: Float64Array, features: Array<[number, number]>, prior: number[]): number[] {
  const classes = prior.length;
  const out = [...prior];
  for (const [f, value] of features) {
    for (let c = 0; c < classes; c++) out[c] += weights[f * classes + c] * value;
  }
  return out;
}

export function softmax(values: number[]): number[] {
  const max = Math.max(...values);
  const exp = values.map((v) => Math.exp(v - max));
  const sum = exp.reduce((a, b) => a + b, 0);
  return exp.map((v) => v / sum);
}

/** The examples as flat arrays, which makes fitting several times faster: features of example e are at start[e]..start[e+1]. */
interface Packed {
  examples: Example[];
  start: Int32Array;
  feature: Int32Array;
  value: Float64Array;
}

function pack(examples: Example[]): Packed {
  const start = new Int32Array(examples.length + 1);
  examples.forEach((e, i) => (start[i + 1] = start[i] + e.features.length));
  const feature = new Int32Array(start[examples.length]);
  const value = new Float64Array(start[examples.length]);
  examples.forEach((e, i) =>
    e.features.forEach(([f, v], j) => {
      feature[start[i] + j] = f;
      value[start[i] + j] = v;
    })
  );
  return { examples, start, feature, value };
}

/** Slope of what fitting minimizes: the weighted cross-entropy plus half the squared weights. */
function gradient(weights: Float64Array, { examples, start, feature, value }: Packed, classes: number): Float64Array {
  const out = weights.slice();
  const off = new Float64Array(classes);
  for (let e = 0; e < examples.length; e++) {
    const { prior, label, weight } = examples[e];
    for (let c = 0; c < classes; c++) off[c] = prior[c];
    for (let k = start[e]; k < start[e + 1]; k++) {
      const row = feature[k] * classes;
      for (let c = 0; c < classes; c++) off[c] += weights[row + c] * value[k];
    }
    let max = -Infinity;
    for (let c = 0; c < classes; c++) if (off[c] > max) max = off[c];
    let sum = 0;
    for (let c = 0; c < classes; c++) sum += off[c] = Math.exp(off[c] - max);
    for (let c = 0; c < classes; c++) off[c] = weight * (off[c] / sum - (c === label ? 1 : 0));
    for (let k = start[e]; k < start[e + 1]; k++) {
      const row = feature[k] * classes;
      for (let c = 0; c < classes; c++) out[row + c] += off[c] * value[k];
    }
  }
  return out;
}

/**
 * The steepest the loss can curve, which sets the step size. For a matrix without negative numbers,
 * max((Av)/v) bounds its largest eigenvalue for any positive v; power iteration tightens the bound.
 */
function curvature({ examples, start, feature, value }: Packed, featureCount: number): number {
  let v = new Float64Array(featureCount).fill(1);
  let bound = Infinity;
  for (let round = 0; round < 15; round++) {
    const next = new Float64Array(featureCount);
    for (let e = 0; e < examples.length; e++) {
      let dot = 0;
      for (let k = start[e]; k < start[e + 1]; k++) dot += v[feature[k]] * value[k];
      for (let k = start[e]; k < start[e + 1]; k++) next[feature[k]] += examples[e].weight * value[k] * dot;
    }
    let ratio = 0;
    let largest = 0;
    for (let f = 0; f < featureCount; f++) {
      ratio = Math.max(ratio, next[f] / v[f]);
      largest = Math.max(largest, next[f]);
    }
    bound = Math.min(bound, ratio);
    if (!largest) break;
    // The floor keeps every entry positive, which the bound needs.
    v = next.map((x) => Math.max(x / largest, 1e-9));
  }
  return 1 + bound / 2;
}

/**
 * Multinomial logistic regression with a prior, by accelerated gradient descent. The penalty pulls the weights
 * to zero, where the scores are the prior's, so without examples nothing changes. The loss has a single minimum
 * and there is no randomness: the same examples always give the same weights, within `tolerance` of the best.
 */
export function fit(
  examples: Example[],
  featureCount: number,
  classes: number,
  { tolerance = 0.01, maxRounds = 500 } = {}
): Float64Array {
  let weights = new Float64Array(featureCount * classes);
  if (!examples.length) return weights;
  const packed = pack(examples);
  const steepest = curvature(packed, featureCount);
  const momentum = (Math.sqrt(steepest) - 1) / (Math.sqrt(steepest) + 1);
  const ahead = weights.slice();
  for (let round = 0; round < maxRounds; round++) {
    const slope = gradient(ahead, packed, classes);
    const next = new Float64Array(weights.length);
    let squares = 0;
    for (let i = 0; i < next.length; i++) {
      next[i] = ahead[i] - slope[i] / steepest;
      ahead[i] = next[i] + momentum * (next[i] - weights[i]);
      squares += slope[i] * slope[i];
    }
    weights = next;
    // The penalty makes the loss curve by at least 1 everywhere, so the minimum is no further away than this.
    if (Math.sqrt(squares) < tolerance) break;
  }
  return weights;
}
