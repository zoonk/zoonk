const FRACTION = /\\frac\{(?<top>\d+)\}\{(?<bottom>\d+)\}/gu;

/** Enough for the samples' fractions; an app passes `speakMath` from `@zoonk/learn` with its own words. */
export function speakFractions(over: string) {
  return (latex: string) => latex.replaceAll(FRACTION, `$<top> ${over} $<bottom>`);
}
