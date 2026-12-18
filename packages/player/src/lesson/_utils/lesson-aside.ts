import {
  type SimulationContent,
  isCaseContent,
} from "@zoonk/core/library/steps/contract/simulation-content";
import { findCodeFenceLines } from "@zoonk/utils/code-fence";
import { findMarkdownTableLines } from "@zoonk/utils/markdown-table";
import { type LessonPlayerState } from "../lesson-player-state";
import { type PlayableLibraryStep } from "../lesson-player-types";
import { isLanguageStep, isQuestionStep, isReadStep } from "./lesson-steps";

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

export type RecapStep = Extract<PlayableLibraryStep, { kind: "explanation" | "workedExample" }>;

function isRecapStep(step: PlayableLibraryStep | undefined): step is RecapStep {
  return (
    step !== undefined &&
    !isLanguageStep(step) &&
    (step.kind === "explanation" || step.kind === "workedExample")
  );
}

const RECAP_QUESTION_KINDS = new Set<PlayableLibraryStep["kind"]>([
  "activity",
  "check",
  "hook",
  "typedAnswer",
]);

export function getLessonRecap(
  state: Pick<LessonPlayerState, "phase" | "position" | "queue" | "results" | "steps">,
): { position: number; step: RecapStep } | null {
  const current = state.steps[state.queue[state.position] ?? ""];

  if (!current || isLanguageStep(current) || isReadStep(current)) {
    return null;
  }

  if (!RECAP_QUESTION_KINDS.has(current.kind)) {
    return null;
  }

  const read = state.queue
    .slice(0, state.position)
    .map((id) => state.steps[id])
    .filter((step) => isRecapStep(step))
    .toSorted((a, b) => a.position - b.position);

  const isChecked = state.phase === "feedback" && current.id in state.results;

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
  recap: { step: RecapStep } | null;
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
  if (!isRecapStep(step)) {
    return null;
  }

  return step.content.title ?? null;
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

function simulationTitle(content: SimulationContent): string {
  if (isCaseContent(content)) {
    return content.case.title;
  }

  const { screen, situation } = content;

  switch (screen.kind) {
    case "run":
      return situation.beats[0]?.prompt ?? "";
    case "wayBack":
      return situation.wayBack.afterBite;
    case "rule":
      return situation.ruleSlots.find((slot) => slot.id === screen.slot)?.prompt ?? "";
    case "twist":
      return situation.twists.find((twist) => twist.id === screen.twist)?.prompt ?? "";
    default:
      return screen satisfies never;
  }
}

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
    case "simulation":
      return shorten(simulationTitle(step.content)) || null;
    case "summary":
      return null;
    default:
      return step satisfies never;
  }
}
