import { splitAtFigures } from "@zoonk/learn/rich-text/rich-text-parser";
import { findCodeFenceLines } from "@zoonk/utils/code-fence";
import { findMarkdownTableLines } from "@zoonk/utils/markdown-table";
import { getFirstSentence } from "@zoonk/utils/string";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import { isHandsOn } from "../../activities/_utils/hands-on-tools";
import { type LessonPlayerState } from "../lesson-player-state";
import { type PlayableLibraryStep } from "../lesson-player-types";
import { isDrawnBoard } from "./drawn-steps";
import {
  type ExplainingStep,
  isExplaining,
  isLanguageStep,
  isQuestionStep,
  isReadStep,
} from "./lesson-steps";

/**
 * A question's tables and code blocks are what it asks about, so they show above it, and its title
 * is the last run of sentences.
 */
export function splitQuestionData(text: string): { data: string | null; question: string } {
  const lines = text.split(/\r?\n/u);
  const dataLines = new Set([...findMarkdownTableLines(lines), ...findCodeFenceLines(lines)]);

  if (dataLines.size === 0) {
    return { data: null, question: text };
  }

  const isProse = (index: number) => !dataLines.has(index) && Boolean(lines[index]?.trim());
  const end = lines.findLastIndex((_, index) => isProse(index));

  if (end === -1) {
    return { data: text, question: "" };
  }

  const start = lines.findLastIndex((_, index) => index < end && !isProse(index)) + 1;

  return {
    data: [...lines.slice(0, start), ...lines.slice(end + 1)].join("\n").trim(),
    question: lines.slice(start, end + 1).join("\n"),
  };
}

const RECAP_QUESTION_KINDS = new Set<PlayableLibraryStep["kind"]>([
  "activity",
  "check",
  "hook",
  "typedAnswer",
]);

export function getLessonRecap(
  state: Pick<
    LessonPlayerState,
    "phase" | "position" | "queue" | "results" | "steps" | "targetLanguage"
  >,
): { position: number; step: ExplainingStep } | null {
  const current = state.steps[state.queue[state.position] ?? ""];

  if (!current || isLanguageStep(current) || isReadStep(current)) {
    return null;
  }

  // A drawn board shows the lesson's own endings, which is what a recap would.
  if (!RECAP_QUESTION_KINDS.has(current.kind) || isDrawnBoard(current)) {
    return null;
  }

  const isChecked = state.phase === "feedback" && current.id in state.results;

  const isTry = current.kind === "activity" && isHandsOn(current.content);

  // Nothing offers help with a try before it's made, and what a language lesson explains is made of
  // the lines its questions ask the learner to remember.
  if (!isChecked && (isTry || state.targetLanguage)) {
    return null;
  }

  const read = state.queue
    .slice(0, state.position)
    .map((id) => state.steps[id])
    .filter((step) => isExplaining(step))
    .toSorted((a, b) => a.position - b.position);

  // A screen written after the question was written knowing it and may answer it.
  const step =
    read.findLast((item) => item.position < current.position) ??
    (isChecked ? read.find((item) => item.position > current.position) : undefined);

  return step ? { position: state.queue.indexOf(step.id), step } : null;
}

export function getRecapMark({
  recap,
  step,
}: {
  recap: { step: ExplainingStep } | null;
  step: PlayableLibraryStep;
}): string | null {
  if (!recap || isLanguageStep(step) || (step.kind !== "check" && step.kind !== "typedAnswer")) {
    return null;
  }

  const { basis } = step.content;

  return basis?.position === recap.step.position ? basis.quote : null;
}

type OutlineRowState = "ahead" | "current" | "read";

export type OutlineRow = { id: string; number: number; state: OutlineRowState; title: string };

function getRowState({ index, position }: { index: number; position: number }): OutlineRowState {
  if (index < position) {
    return "read";
  }

  return index === position ? "current" : "ahead";
}

function getReadingTitle(step: PlayableLibraryStep | undefined): string | null {
  if (!isExplaining(step)) {
    return null;
  }

  return step.content.title ?? null;
}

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

/** Every screen of a company's lesson, by its name. */
export function getScreenRows(
  {
    passed,
    position,
    queue,
    steps,
  }: Pick<LessonPlayerState, "passed" | "position" | "queue" | "steps">,
  language: string,
): OutlineRow[] {
  return queue.flatMap((id, index) => {
    const title = getScreenName(steps[id], language).trim().replace(SENTENCE_END, "");
    const wasRead = index !== position && passed.includes(id);

    return title
      ? [
          {
            id,
            number: index + 1,
            state: wasRead ? "read" : getRowState({ index, position }),
            title,
          },
        ]
      : [];
  });
}

export function getLessonOutline(state: Pick<LessonPlayerState, "position" | "queue" | "steps">): {
  questions: number;
  rows: OutlineRow[];
} {
  const rows = state.queue.flatMap((id, index) => {
    const title = getReadingTitle(state.steps[id]);

    if (!title) {
      return [];
    }

    return [{ id, rowState: getRowState({ index, position: state.position }), title }];
  });

  const questions = new Set(
    state.queue.filter((id) => {
      const step = state.steps[id];
      return step !== undefined && !isLanguageStep(step) && isQuestionStep(step);
    }),
  ).size;

  return {
    questions,
    rows: rows.map((row, index) => ({
      id: row.id,
      number: index + 1,
      state: row.rowState,
      title: row.title,
    })),
  };
}

const QUOTE_LENGTH = 80;

function shorten(text: string): string {
  const line = text.replaceAll(/\s+/gu, " ").trim();

  if (line.length <= QUOTE_LENGTH) {
    return line;
  }

  const cut = line.slice(0, QUOTE_LENGTH);
  const lastSpace = cut.lastIndexOf(" ");

  return `${(lastSpace > QUOTE_LENGTH / 2 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

export function getTutorQuoteText(step: PlayableLibraryStep): string | null {
  if (isLanguageStep(step)) {
    return null;
  }

  switch (step.kind) {
    case "check":
    case "typedAnswer":
      return shorten(splitQuestionData(step.content.question).question) || null;
    case "hook":
      return step.content.variant === "guess"
        ? shorten(splitQuestionData(step.content.question).question) || null
        : null;
    case "activity":
    case "spokenAnswer":
      return shorten(step.content.prompt) || null;
    case "explanation":
    case "workedExample":
      return step.content.title ? shorten(step.content.title) : null;
    case "summary":
      return null;
    default:
      return step satisfies never;
  }
}
