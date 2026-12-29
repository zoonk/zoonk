import { type SpokenLimits } from "../language-lesson-stage";

/** A prompt says each limit with its unit: "11 syllables", "16 beats". */
export function fillSpokenLimits({
  limits,
  template,
}: {
  limits: SpokenLimits | null;
  template: string;
}): string {
  return limits
    ? template
        .replaceAll("{{MAX_LINE_LENGTH}}", `${limits.line} ${limits.unit}`)
        .replaceAll("{{MAX_PHRASE_LENGTH}}", `${limits.phrase} ${limits.unit}`)
        .replaceAll("{{MAX_UNTAUGHT_LENGTH}}", `${limits.untaught} ${limits.unit}`)
        .replaceAll("{{MAX_WORD_LENGTH}}", `${limits.word} ${limits.unit}`)
    : template;
}
