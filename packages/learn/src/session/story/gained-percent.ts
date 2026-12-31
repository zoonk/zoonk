const PERCENT = 100;
const LEAST_SHARE = 1 / PERCENT;
const DIGITS = [0, 1, 2] as const;

type Digits = (typeof DIGITS)[number];

export type GainedPercent = {
  digits: Digits;
  /** Both in steps of the last digit shown, so a count runs through every one of them. */
  from: number;
  to: number;
};

function getSteps(digits: Digits): number {
  return PERCENT * 10 ** digits;
}

/** A share that isn't whole never reads as 100%. */
function toSteps({ digits, share }: { digits: Digits; share: number }): number {
  const steps = getSteps(digits);
  return share < 1 ? Math.min(steps - 1, Math.round(share * steps)) : steps;
}

/**
 * What a stage added to the goal, in the fewest decimals that show it moved. Null under 1%, which
 * would read as nothing done.
 */
export function getGainedPercent({ from, to }: { from: number; to: number }): GainedPercent | null {
  if (to < LEAST_SHARE) {
    return null;
  }

  const drawn = DIGITS.map((digits) => ({
    digits,
    from: toSteps({ digits, share: from }),
    to: toSteps({ digits, share: to }),
  }));

  return drawn.find((percent) => percent.from !== percent.to) ?? drawn[0] ?? null;
}

export function toShare({ digits, steps }: { digits: Digits; steps: number }): number {
  return steps / getSteps(digits);
}
