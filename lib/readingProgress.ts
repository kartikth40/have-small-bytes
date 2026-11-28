/**
 * Reading progress in [0, 1] for an article body.
 * @param top      document-relative top of the article body (px)
 * @param height   height of the article body (px)
 * @param viewport viewport height (px)
 * @param scrollY  current scroll offset (px)
 * 0 at or above the top, 1 once the end of the body reaches the bottom of the viewport.
 */
export function computeProgress(top: number, height: number, viewport: number, scrollY: number): number {
  if (![top, height, viewport, scrollY].every(Number.isFinite)) return 0
  const range = height - viewport
  if (range <= 0) return scrollY > top ? 1 : 0
  const value = (scrollY - top) / range
  return Math.min(1, Math.max(0, value))
}
