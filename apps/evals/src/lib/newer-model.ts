import { GATEWAY_PRICES } from "@zoonk/ai/pricing/call-cost";

/** How far behind on cost, wait or reader preference still counts as only slightly worse. */
const SLIGHT_SHARE = 0.1;

/** How many more outputs in 100 may miss: a miss in shared content reaches every learner. */
const SLIGHT_MISSES_PER_100 = { private: 5, shared: 3 } as const;

/** Keeps a gap of exactly the limit within it, whatever the order the numbers were added in. */
const ROUNDING = 1e-9;

export function releasedOn(model: string): string | undefined {
  const [id = model] = model.split(/[:@]/u);
  return GATEWAY_PRICES.released[id];
}

function makerOf(model: string): string | undefined {
  return model.split("/")[0];
}

/**
 * Only a maker's own later model is the newer one: another maker's is a different choice, which has
 * to be better. Without both release dates, neither counts as newer.
 */
export function isNewerModel(model: string, rival: string): boolean {
  const released = releasedOn(model);
  const rivalReleased = releasedOn(rival);

  return (
    makerOf(model) === makerOf(rival) &&
    released !== undefined &&
    rivalReleased !== undefined &&
    released > rivalReleased
  );
}

/** `more` is what the newer model costs, waits or trails by beyond the older one's `base`. */
export function isAtMostSlight(more: number, base: number): boolean {
  return more <= base * SLIGHT_SHARE + ROUNDING;
}

/** `share` is how much larger the newer model's share of missed outputs is. */
export function missesSlightlyMore({
  distribution,
  share,
}: {
  distribution: keyof typeof SLIGHT_MISSES_PER_100;
  share: number;
}): boolean {
  return share * 100 <= SLIGHT_MISSES_PER_100[distribution] + ROUNDING;
}
