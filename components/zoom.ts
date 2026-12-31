/** Zooming a photo inside a scrolling frame, in numbers only (tests/unit/zoom.test.ts). */
export interface ZoomView {
  /** 1 fills the frame's width. */
  zoom: number;
  left: number;
  top: number;
}

export const MAX_ZOOM = 6;

/**
 * Change the zoom to `zoom` while the spot of the photo under `point` stays there. `point` is measured
 * from the frame's top left corner; `left` and `top` are how far the photo is scrolled.
 */
export function zoomAt(view: ZoomView, zoom: number, point: { x: number; y: number }): ZoomView {
  const next = Math.min(MAX_ZOOM, Math.max(1, zoom));
  const ratio = next / view.zoom;
  return {
    zoom: next,
    left: Math.max(0, (view.left + point.x) * ratio - point.x),
    top: Math.max(0, (view.top + point.y) * ratio - point.y)
  };
}
