/**
 * Words beside a number in the mono font. Its space is a digit wide, which reads as a double space
 * between Korean words, so Korean closes it. A caller's `font-sans` takes the class off.
 */
export const MONO_WORDS_CLASS = "font-mono [&.font-mono:lang(ko)]:[word-spacing:-0.3em]";
