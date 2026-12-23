const FRACTION = /\\frac\{(?<top>\d+)\}\{(?<bottom>\d+)\}/gu;

/** Enough for the samples' fractions; an app passes `speakMath` from `@zoonk/learn` with its own words. */
export function speakFractions(say: (fraction: { bottom: string; top: string }) => string) {
  return (latex: string) =>
    latex.replaceAll(FRACTION, (_, top: string, bottom: string) => say({ bottom, top }));
}
