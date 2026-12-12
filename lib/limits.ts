// Initial, conservative safety budgets. These are not engine limits; they keep
// the tab responsive on typical devices and should only be raised after measuring.

export interface Budget {
  totalMiB: number;
  pages: number;
  /** Max pixels rendered for a single page image. */
  maxPagePixels: number;
}

export const LIMITS: { desktop: Budget; mobile: Budget } = {
  desktop: { totalMiB: 150, pages: 500, maxPagePixels: 40_000_000 },
  mobile: { totalMiB: 50, pages: 200, maxPagePixels: 16_000_000 },
};

/** Coarse device class: touch-first or small screens use the mobile budget. */
export function currentBudget(): Budget {
  if (typeof window === "undefined") return LIMITS.desktop;
  const coarse = window.matchMedia?.("(pointer: coarse)").matches;
  const small = Math.min(window.screen?.width ?? 1024, window.screen?.height ?? 1024) < 700;
  return coarse || small ? LIMITS.mobile : LIMITS.desktop;
}

export const MiB = 1024 * 1024;
