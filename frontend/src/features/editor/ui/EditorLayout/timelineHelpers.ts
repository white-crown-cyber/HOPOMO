/** Timeline pixel <-> time conversions.
 *
 *  pxPerSecond: how many pixels one second of timeline occupies.
 *  startOffsetX: pixels from the track's left edge to time 0 (room for a
 *  playhead / time labels if desired later).
 */

export function timeToX(seconds: number, pxPerSecond: number): number {
  return seconds * pxPerSecond
}

export function xToTime(px: number, pxPerSecond: number): number {
  return px / pxPerSecond
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}
