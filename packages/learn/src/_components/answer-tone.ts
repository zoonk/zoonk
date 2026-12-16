/* In a module of their own so server components (the public pages) can draw an answer too. */

export type AnswerOptionResult = "guess" | "right" | "wrong";

/* Forced colors drop the tint and the ring, so a pick or a verdict keeps an outline there. */
const FORCED_OUTLINE =
  "forced-colors:outline-2 forced-colors:-outline-offset-2 forced-colors:outline-solid";

/** An inset line keeps the row in place. A missed answer is right but the learner didn't give it. */
export const ANSWER_LINE = {
  missed: "outline-success border-transparent outline-2 -outline-offset-2 outline-dashed",
  right: "border-success ring-success ring-1 ring-inset",
} as const;

export const ANSWER_TONE = {
  guess: `ring-foreground/40 ring-[1.5px] ring-inset ${FORCED_OUTLINE}`,
  idle: "ring-input ring-1 ring-inset",
  picked: `bg-selected-tint contrast-more:ring-input ring-1 ring-transparent ring-inset ${FORCED_OUTLINE}`,
  right: `bg-success/9 ring-success ring-[1.5px] ring-inset ${FORCED_OUTLINE}`,
  wrong: `bg-destructive/9 ring-destructive in-data-arrives:animate-dip ring-[1.5px] ring-inset ${FORCED_OUTLINE}`,
} as const;

export const ANSWER_HELD_TONE = `data-held:bg-selected-tint data-held:ring-transparent contrast-more:data-held:ring-input forced-colors:data-held:outline-2 forced-colors:data-held:-outline-offset-2 forced-colors:data-held:outline-solid data-[held=unchecked]:bg-transparent! data-[held=unchecked]:ring-input! forced-colors:data-[held=unchecked]:outline-none!`;

/** An answer's box without a text size, for a piece that takes the size of where it sits. */
export const ANSWER_BOX_CLASS =
  "relative flex w-full items-start gap-3 rounded-xl px-4 py-3.25 text-left leading-6 font-medium wrap-break-word";

export const ANSWER_OPTION_CLASS = `text-reading ${ANSWER_BOX_CLASS}`;

/**
 * A verdict's mark where an answer's key was. Inside a container marked `data-arrives`, for the
 * verdict a press just earned, its strokes draw in (a check from its short stroke) and a wrong
 * answer dips once (`ANSWER_TONE.wrong`). A verdict shown again is still.
 */
export const ANSWER_MARK_CLASS =
  "flex size-5 items-center justify-center [&_svg]:size-4 in-data-arrives:[&_svg]:animate-draw in-data-[result=right]:[--draw-from:-24]";
