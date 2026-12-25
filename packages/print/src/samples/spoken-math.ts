const FRACTION = /\\frac\{(?<top>\d+)\}\{(?<bottom>\d+)\}/gu;

/** Enough for the samples' fractions; an app passes `speakMath` from `@zoonk/learn` with its own words. */
export function speakFractions(say: (fraction: { bottom: string; top: string }) => string) {
  return (latex: string) =>
    latex.replaceAll(FRACTION, (_, top: string, bottom: string) => say({ bottom, top }));
}

/** One of them is 6/8. */
export const LIKE_SIX_EIGHTHS = [
  String.raw`$\frac{2}{6}$`,
  String.raw`$\frac{3}{4}$`,
  String.raw`$\frac{4}{10}$`,
  String.raw`$\frac{1}{2}$`,
];
