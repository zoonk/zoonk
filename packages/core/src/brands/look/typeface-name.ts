const ENDING = /\.[a-z\d]+$/iu;
/** `[wght]`, or `VariableFont_opsz,wght`, in a file that varies. */
const AXES = /\[[^\]]*\]|Variable(?:Font)?(?:\s[a-z]{4}(?:,[a-z]{4})*)?/gu;

const WEIGHTS =
  /\b(?:(?:extra|semi|demi|ultra)[\s_-]?)?(?:thin|hairline|light|regular|normal|book|roman|medium|bold|black|heavy)\b|\b(?:italic|oblique|webfont|\d00)\b/giu;

const WORD_START = /(?<=[a-z])(?=[A-Z])/gu;

const tidy = (text: string) => text.replaceAll(/[\s_-]+/gu, " ").trim();

/** What a person calls the typeface in a file, such as Halden for `Halden-SemiBold.woff2`. */
export function readTypefaceName(fileName: string): string {
  const whole = tidy(fileName.replace(ENDING, ""));

  const name = tidy(
    whole.replaceAll(AXES, " ").replaceAll(WORD_START, " ").replaceAll(WEIGHTS, " "),
  );

  return name || whole;
}
