import { type GoalKind, type GoalSetStop, type StudySessionBlock } from "@zoonk/db";
import { SHORT_TRICKSTER_QUESTIONS, hasTrickster } from "../../checkpoints/checkpoint-rules";
import { CHECKPOINT_CALL_BLOCK_MINUTES } from "../../language/conversations/conversation-rules";
import { getBlockItemIds, readBlockPayload } from "../../sessions/block-payload";
import { type HeldStart } from "../../sessions/next-hold-contract";
import { type GoalStop, type StopKind } from "../set-contract";
import { type PlannedStop } from "./planned-set";

export type StopLesson = { description: string; title: string; writing: boolean };

export type StopBlock = Pick<
  StudySessionBlock,
  "estimatedMinutes" | "id" | "payload" | "sessionId" | "startedAt" | "status"
>;

/** How far a started stop is: its questions or screens answered, and a lesson's screens. */
export type StopProgress = { screens: number | null; answered: number };

/** What a stop's row shows that only its content or its block knows. */
export type StopContext = StopProgress & {
  block: StopBlock | null;
  goalKind: GoalKind;
  hold: HeldStart | null;
  lesson: StopLesson | null;
  /** True for the challenges a goal needs won to finish, which no skip takes away. */
  required: boolean;
  /** A long task's real size, read from the paper it will sit. */
  size: {
    paper?: GoalStop["paper"];
    summary?: string | null;
    title?: string | null;
    minutes: number | null;
    number: number | null;
    questions: number | null;
  } | null;
};

type StopSource = PlannedStop & Partial<Pick<GoalSetStop, "status">>;

type StopSize = Pick<GoalStop, "big" | "fullPaper" | "kind" | "minutes" | "questions">;

const PLAIN = { big: false, fullPaper: false } as const;

function getStartedQuestions(block: StopBlock | null): number | null {
  const count = block ? getBlockItemIds(readBlockPayload(block)).length : 0;
  return count > 0 ? count : null;
}

/** Null until its questions are chosen: a practice or a phase's fight can start with fewer than it aims for. */
function sizeQuestions(kind: StopKind, questions: number | null): StopSize {
  return { ...PLAIN, kind, minutes: null, questions };
}

function sizeLongTask({ context, stop }: { context: StopContext; stop: StopSource }): StopSize {
  const { block, size } = context;
  const minutes = size?.minutes ?? block?.estimatedMinutes ?? null;

  if (stop.kind === "mock") {
    return {
      big: false,
      fullPaper: true,
      kind: "mock",
      minutes,
      questions: size?.questions ?? null,
    };
  }

  return {
    ...PLAIN,
    kind: stop.kind === "essay" ? "essay" : "test",
    minutes,
    questions: getStartedQuestions(block) ?? size?.questions ?? null,
  };
}

function sizePhaseEvent({ block, goalKind }: StopContext): StopSize {
  return goalKind === "language"
    ? {
        ...PLAIN,
        kind: "call",
        minutes: block?.estimatedMinutes ?? CHECKPOINT_CALL_BLOCK_MINUTES,
        questions: null,
      }
    : { ...sizeQuestions("trickster", getStartedQuestions(block)), big: true };
}

function getStopSize({ context, stop }: { context: StopContext; stop: StopSource }): StopSize {
  const started = getStartedQuestions(context.block);

  switch (stop.kind) {
    case "lesson":
      return { ...PLAIN, kind: "lesson", minutes: null, questions: null };
    case "practice":
      return sizeQuestions("practice", started);
    case "trickster":
      return hasTrickster(context.goalKind)
        ? sizeQuestions("trickster", started ?? SHORT_TRICKSTER_QUESTIONS)
        : sizeQuestions("practice", started);
    case "phaseEvent":
      return sizePhaseEvent(context);
    case "mock":
    case "essay":
    case "test":
      return sizeLongTask({ context, stop });
    default:
      return stop.kind satisfies never;
  }
}

function getStatus({ block, stop }: { block: StopBlock | null; stop: StopSource }) {
  const saved = stop.status ?? "todo";

  if (saved !== "todo") {
    return saved;
  }

  return block?.status === "active" && block.startedAt ? "active" : "todo";
}

function getAnsweredShare({
  context,
  status,
  total,
}: {
  context: StopContext;
  status: GoalStop["status"];
  total: number | null;
}): number {
  if (status === "done" || status === "known") {
    return 1;
  }

  return status === "active" && total ? Math.min(1, context.answered / total) : 0;
}

function stopWords(stop: StopSource, { lesson, size }: StopContext) {
  return stop.kind === "lesson"
    ? { summary: lesson?.description ?? null, title: lesson?.title ?? stop.title }
    : { summary: size?.summary ?? null, title: size?.title ?? null };
}

/** A stop as a screen reads it, before or after its set opens. */
export function toStopView({
  context,
  stop,
}: {
  context: StopContext;
  stop: StopSource;
}): GoalStop {
  const { block, hold, lesson, required, size } = context;
  const status = getStatus({ block, stop });
  const sized = getStopSize({ context, stop });
  const open = status === "todo" || status === "active";

  return {
    ...sized,
    answeredShare: getAnsweredShare({
      context,
      status,
      total: sized.kind === "lesson" ? context.screens : sized.questions,
    }),
    blockId: block?.id ?? null,
    canSkip: open && !required,
    hold,
    key: stop.key,
    lessonId: stop.lessonId,
    number: size?.number ?? null,
    ...(size?.paper && { paper: size.paper }),
    planItemId: stop.planItemId,
    sessionId: block?.sessionId ?? null,
    status,
    ...stopWords(stop, context),
    wait: open && lesson?.writing ? "writing" : null,
  };
}
