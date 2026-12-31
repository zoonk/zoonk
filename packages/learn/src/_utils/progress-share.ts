const LEAST_STEP = 0.001;
const WHOLE_PERCENT = 0.01;
const WHOLE_FROM = 0.1;

/**
 * A stage of a long plan is worth a fraction of a percent, so under 10% a share has a decimal: every
 * stage moves it. Honest at its ends: begun never reads "0%", nor nearly done "100%".
 */
export function formatProgressShare({
  formatShare,
  share,
}: {
  formatShare: (share: number, digits?: number) => string;
  share: number;
}): string {
  if (share > 0 && share < LEAST_STEP / 2) {
    return `<${formatShare(LEAST_STEP, 1)}`;
  }

  if (share < 1 && share >= 1 - WHOLE_PERCENT / 2) {
    return `>${formatShare(1 - WHOLE_PERCENT)}`;
  }

  return share < WHOLE_FROM ? formatShare(share, 1) : formatShare(share);
}
