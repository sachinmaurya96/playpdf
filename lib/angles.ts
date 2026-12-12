/** Normalises any multiple of 90 to 0, 90, 180 or 270. */
export function normalizeAngle(deg: number): 0 | 90 | 180 | 270 {
  return ((((Math.round(deg / 90) * 90) % 360) + 360) % 360) as 0 | 90 | 180 | 270;
}
