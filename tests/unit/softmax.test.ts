import { describe, expect, it } from "vitest";
import { fit, scores, softmax, type Example } from "@/lib/learning/softmax";

/** What fitting should minimize, written out separately from the code that does it. */
function loss(weights: Float64Array, examples: Example[]): number {
  const penalty = weights.reduce((sum, w) => sum + (w * w) / 2, 0);
  return examples.reduce((sum, e) => {
    const raw = e.prior.map((p, c) => p + e.features.reduce((s, [f, v]) => s + weights[f * e.prior.length + c] * v, 0));
    const total = raw.reduce((s, r) => s + Math.exp(r), 0);
    return sum - e.weight * Math.log(Math.exp(raw[e.label]) / total);
  }, penalty);
}

const EXAMPLES: Example[] = [
  { features: [[0, 1], [1, 0.5]], prior: [2, 0, 0], label: 1, weight: 4 },
  { features: [[1, 1], [2, 0.3]], prior: [0, 2, 0], label: 1, weight: 0.5 },
  { features: [[0, 0.7], [3, 1]], prior: [0, 0, 1], label: 0, weight: 2 },
  { features: [[2, 1], [3, 0.2]], prior: [0, 0, 1], label: 2, weight: 1 }
];

describe("softmax", () => {
  it("turns scores into probabilities, even very large ones", () => {
    expect(softmax([0, 0])).toEqual([0.5, 0.5]);
    expect(softmax([1000, 0])[0]).toBeCloseTo(1);
    expect(softmax([1, 2, 3]).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
  });
});

describe("fit", () => {
  it("finds the minimum: moving any weight either way makes the loss worse", () => {
    const weights = fit(EXAMPLES, 4, 3, { tolerance: 1e-6 });
    const best = loss(weights, EXAMPLES);
    for (let i = 0; i < weights.length; i++) {
      for (const step of [-0.01, 0.01]) {
        const moved = weights.slice();
        moved[i] += step;
        expect(loss(moved, EXAMPLES)).toBeGreaterThan(best);
      }
    }
  });

  it("leaves the prior alone when there is nothing to learn from", () => {
    const weights = fit([], 4, 3);
    expect(scores(weights, [[0, 1], [2, 1]], [0, 3, 0])).toEqual([0, 3, 0]);
  });

  it("gives the same weights for the same examples", () => {
    expect(fit(EXAMPLES, 4, 3)).toEqual(fit(EXAMPLES, 4, 3));
  });

  it("does not depend on the order of the examples beyond rounding", () => {
    const a = fit(EXAMPLES, 4, 3, { tolerance: 1e-6 });
    const b = fit([...EXAMPLES].reverse(), 4, 3, { tolerance: 1e-6 });
    a.forEach((w, i) => expect(b[i]).toBeCloseTo(w, 5));
  });

  it("moves further with more evidence", () => {
    const gap = (weight: number) => {
      const example: Example = { features: [[0, 1]], prior: [2, 0], label: 1, weight };
      const [first, second] = scores(fit([example], 1, 2), [[0, 1]], [2, 0]);
      return second - first;
    };
    expect(gap(0.5)).toBeGreaterThan(-2);
    expect(gap(4)).toBeGreaterThan(gap(0.5));
  });
});
