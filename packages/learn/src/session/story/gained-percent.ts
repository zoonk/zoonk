const WHOLE = 100;
const TENTHS = 10;

export type GainedPercent = {
  digits: 0 | 1;
  /** Both in steps of the last digit shown, so a count runs through every one of them. */
  from: number;
  to: number;
};

/** A share that isn't whole never reads as 100%. */
function toSteps({ share, steps }: { share: number; steps: number }): number {
  return share < 1 ? Math.min(steps - 1, Math.round(share * steps)) : steps;
}

/** What a stage added to the goal: one decimal where the whole number alone would show no change. */
export function getGainedPercent({ from, to }: { from: number; to: number }): GainedPercent {
  const whole = {
    from: toSteps({ share: from, steps: WHOLE }),
    to: toSteps({ share: to, steps: WHOLE }),
  };

  return whole.from === whole.to
    ? {
        digits: 1,
        from: toSteps({ share: from, steps: WHOLE * TENTHS }),
        to: toSteps({ share: to, steps: WHOLE * TENTHS }),
      }
    : { digits: 0, ...whole };
}

export function toShare({ digits, steps }: { digits: 0 | 1; steps: number }): number {
  return steps / (digits === 0 ? WHOLE : WHOLE * TENTHS);
}
