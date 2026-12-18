/** Word boxes as OCR.space returns them with isOverlayRequired=true. */
export interface OverlayWord {
  WordText: string;
  Left: number;
  Top: number;
  Width: number;
  Height: number;
}
export interface OverlayLine {
  Words: OverlayWord[];
}

interface Segment {
  text: string;
  left: number;
  right: number;
  /** Vertical centre at the left and right ends; they differ when the paper is tilted. */
  yLeft: number;
  yRight: number;
  slope: number;
  /** How much to trust `slope`: short segments such as "2.49 F" give noisy ones. */
  weight: number;
  height: number;
}

const centreX = (w: OverlayWord) => w.Left + w.Width / 2;
const centreY = (w: OverlayWord) => w.Top + w.Height / 2;

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
}

function toSegment(words: OverlayWord[]): Segment {
  const sorted = [...words].sort((a, b) => a.Left - b.Left);
  const left = sorted[0].Left;
  const right = Math.max(...sorted.map((w) => w.Left + w.Width));
  const meanX = sorted.reduce((s, w) => s + centreX(w), 0) / sorted.length;
  const meanY = sorted.reduce((s, w) => s + centreY(w), 0) / sorted.length;
  const spread = sorted.reduce((s, w) => s + (centreX(w) - meanX) ** 2, 0);
  const slope = spread > 0 ? sorted.reduce((s, w) => s + (centreX(w) - meanX) * (centreY(w) - meanY), 0) / spread : 0;
  // A tilted word's bounding box is taller than its letters; the shortest box is closest to the truth.
  const height = Math.min(...sorted.map((w) => w.Height));
  const span = centreX(sorted[sorted.length - 1]) - centreX(sorted[0]);
  return {
    text: sorted.map((w) => w.WordText).join(" "),
    left,
    right,
    yLeft: meanY,
    yRight: meanY,
    slope,
    weight: span > 3 * height ? span : 0,
    height
  };
}

/**
 * Rebuild printed rows from word positions. The OCR service splits a row into separate lines when the
 * photo is tilted or the paper curls, which separates item names from their prices. Each segment is
 * joined to the one on its right that it meets when extended along the local tilt of the paper.
 */
export function overlayToText(lines: OverlayLine[]): string {
  const segments = lines.filter((l) => l.Words?.length).map((l) => toSegment(l.Words));
  if (!segments.length) return "";

  const rowHeight = median(segments.map((s) => s.height));
  const trusted = segments.filter((s) => s.weight > 0);
  const typicalSlope = median(trusted.map((s) => s.slope));

  // Tilt near a height on the page: curled paper tilts differently at the top and the bottom.
  const slopeAt = (y: number) => {
    let sum = typicalSlope * rowHeight;
    let total = rowHeight;
    for (const s of trusted) {
      if (Math.abs(s.slope - typicalSlope) > 0.15) continue;
      const w = s.weight * Math.exp(-(((s.yLeft - y) / (4 * rowHeight)) ** 2));
      sum += s.slope * w;
      total += w;
    }
    return sum / total;
  };

  const tilt = new Map<Segment, number>();
  for (const s of segments) tilt.set(s, slopeAt(s.yLeft));
  for (const s of segments) {
    const half = ((s.right - s.left) / 2) * tilt.get(s)!;
    s.yLeft -= half;
    s.yRight += half;
  }

  const pairs: Array<{ a: Segment; b: Segment; cost: number }> = [];
  for (const a of segments) {
    for (const b of segments) {
      if (a === b || b.left < a.right - rowHeight / 2) continue;
      const gap = Math.max(0, b.left - a.right);
      const miss = Math.abs(a.yRight + (gap * (tilt.get(a)! + tilt.get(b)!)) / 2 - b.yLeft);
      if (miss < rowHeight * 0.75) pairs.push({ a, b, cost: miss + gap * 0.02 });
    }
  }
  pairs.sort((p, q) => p.cost - q.cost);

  const next = new Map<Segment, Segment>();
  const previous = new Map<Segment, Segment>();
  for (const { a, b } of pairs) {
    if (next.has(a) || previous.has(b)) continue;
    next.set(a, b);
    previous.set(b, a);
  }

  const middle = median(segments.map((s) => (s.left + s.right) / 2));
  return segments
    .filter((s) => !previous.has(s))
    .map((first) => {
      const parts: string[] = [];
      for (let s: Segment | undefined = first; s; s = next.get(s)) parts.push(s.text);
      return { text: parts.join("\t"), y: first.yLeft + (middle - first.left) * tilt.get(first)! };
    })
    .sort((a, b) => a.y - b.y)
    .map((row) => row.text)
    .join("\n");
}
