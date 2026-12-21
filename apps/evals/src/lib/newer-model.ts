import { GATEWAY_PRICES } from "@zoonk/ai/pricing/call-cost";

/** How far behind on cost, wait or reader preference still counts as only slightly worse. */
const SLIGHT_SHARE = 0.1;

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

export function isSlight(difference: number, base: number): boolean {
  return Math.abs(difference) <= Math.abs(base) * SLIGHT_SHARE;
}
