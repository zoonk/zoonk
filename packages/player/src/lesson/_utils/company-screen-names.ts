import { splitAtFigures } from "@zoonk/learn/rich-text/rich-text-parser";
import { getFirstSentence } from "@zoonk/utils/string";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import { type LessonPlayerState } from "../lesson-player-state";
import { type PlayableLibraryStep } from "../lesson-player-types";
import { type OutlineRow } from "./lesson-aside";

const SENTENCE_END = /[.。:：]$/u;
/** What a screen asks is often after what it's about. */
const QUESTION = /[^.!?。！？]+[?？]$/u;

/** What a screen of a company's lesson says, without the code or the table under it. */
export function getScreenWords(step: PlayableLibraryStep | undefined): string {
  if (step?.kind === "explanation") {
    return toPlainLine(splitAtFigures(step.content.text)?.words ?? step.content.text);
  }

  if (step?.kind === "hook") {
    const { content } = step;
    return toPlainLine(content.variant === "guess" ? content.question : content.text);
  }

  return step?.kind === "activity" ? toPlainLine(step.content.prompt) : "";
}

/** The name its writer gave it, or the first thing it says. */
function getScreenName(step: PlayableLibraryStep | undefined, language: string): string {
  const words = getScreenWords(step);

  if (step?.kind === "explanation") {
    return toPlainLine(step.content.title ?? getFirstSentence(words, language));
  }

  return QUESTION.exec(words)?.[0] ?? getFirstSentence(words, language);
}

/** Every screen of a company's lesson, by its name. A press opens any of them, so only what was shown is read. */
export function getScreenRows({
  language,
  shown,
  state: { position, queue, steps },
}: {
  language: string;
  shown: readonly string[];
  state: Pick<LessonPlayerState, "position" | "queue" | "steps">;
}): OutlineRow[] {
  return queue.flatMap((id, index) => {
    const title = getScreenName(steps[id], language).trim().replace(SENTENCE_END, "");
    const known = shown.includes(id) ? "read" : "ahead";

    return title
      ? [{ id, number: index + 1, state: index === position ? "current" : known, title }]
      : [];
  });
}
