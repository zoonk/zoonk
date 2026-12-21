import { GATEWAY_PRICES } from "@zoonk/ai/pricing/call-cost";

/** How far behind on cost, wait or reader preference still counts as only slightly worse. */
const SLIGHT_SHARE = 0.1;

/** Keeps a gap of exactly the limit within it, whatever the order the numbers were added in. */
export const ROUNDING = 1e-9;

function releasedOn(model: string): string | undefined {
  const [id = model] = model.split(/[:@]/u);
  return GATEWAY_PRICES.released[id];
}

/** Without both release dates, neither model counts as the newer one. */
export function isNewerModel(model: string, rival: string): boolean {
  const released = releasedOn(model);
  const rivalReleased = releasedOn(rival);

  return released !== undefined && rivalReleased !== undefined && released > rivalReleased;
}

/** `more` is what the newer model costs, waits or trails by beyond the older one's `base`. */
export function isAtMostSlight(more: number, base: number): boolean {
  return more <= base * SLIGHT_SHARE + ROUNDING;
}
