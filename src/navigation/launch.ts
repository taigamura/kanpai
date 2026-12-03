// Hand-off for the tile→game zoom (A3): Home records the tapped tile's window rect + ink right
// before navigating; GameFrame takes it once on mount and grows a same-colored layer from that
// rect to full screen. One-shot, so re-renders or later games never replay a stale zoom.
export type Launch = { x: number; y: number; w: number; h: number; color: string };

let pending: Launch | null = null;

export function setLaunch(l: Launch | null) {
  pending = l;
}

export function takeLaunch(): Launch | null {
  const l = pending;
  pending = null;
  return l;
}

// True while a zoom is queued (App skips its route cross-fade so the zoom isn't half-faded).
export function hasLaunch(): boolean {
  return pending != null;
}
