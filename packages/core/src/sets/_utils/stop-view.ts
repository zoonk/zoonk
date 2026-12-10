import { type GoalKind, type GoalSetStop, type StudySessionBlock } from "@zoonk/db";
import { getCheckpointMinutes } from "../../checkpoints/checkpoint-minutes";
import {
  CHECKPOINT_QUESTIONS,
  WEEKLY_TRICKSTER_QUESTIONS,
} from "../../checkpoints/checkpoint-rules";
import { CHECKPOINT_CALL_BLOCK_MINUTES } from "../../language/conversations/conversation-rules";
import { DEFAULT_LESSON_MINUTES } from "../../plans/path/plan-units";
import { PRACTICE_MINUTES_PER_QUESTION, toMinutes } from "../../sessions/block-minutes";
import { getBlockItemIds, readBlockPayload } from "../../sessions/block-payload";
import { type HeldStart } from "../../sessions/next-hold-contract";
import { type GoalStop, type StopKind } from "../set-contract";
import { type PlannedStop } from "./planned-set";
import { SET_PRACTICE_QUESTIONS } from "./set-practice-rules";

export type StopLesson = {
  description: string;
  estimatedMinutes: number;
  title: string;
  writing: boolean;
};

export type StopBlock = Pick<
  StudySessionBlock,
  "estimatedMinutes" | "id" | "payload" | "sessionId" | "startedAt" | "status"
>;

/** How far a started stop is: its questions or screens answered, and a lesson's answerable screens. */
export type StopProgress = { answerable: number | null; answered: number };

/** What a stop's row shows that only its content or its block knows. */
export type StopContext = StopProgress & {
  block: StopBlock | null;
  goalKind: GoalKind;
  hold: HeldStart | null;
  lesson: StopLesson | null;
  /** True for the challenges a goal needs won to finish, which no skip takes away. */
  required: boolean;
  /** A long task's real size, read from the paper it will sit. */
  size: { minutes: number | null; number: number | null; questions: number | null } | null;
};

type StopSource = PlannedStop & Partial<Pick<GoalSetStop, "status">>;

type StopSize = Pick<GoalStop, "big" | "fullPaper" | "kind" | "minutes" | "questions">;

const PLAIN = { big: false, fullPaper: false } as const;

function getStartedQuestions(block: StopBlock | null): number | null {
  const count = block ? getBlockItemIds(readBlockPayload(block)).length : 0;
  return count > 0 ? count : null;
}

function sizeQuestions(kind: StopKind, questions: number): StopSize {
  return { ...PLAIN, kind, minutes: getCheckpointMinutes(questions), questions };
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
    : {
        ...sizeQuestions("trickster", getStartedQuestions(block) ?? CHECKPOINT_QUESTIONS),
        big: true,
      };
}

function getStopSize({ context, stop }: { context: StopContext; stop: StopSource }): StopSize {
  const { block, lesson } = context;
  const started = getStartedQuestions(block);

  switch (stop.kind) {
    case "lesson":
      return {
        ...PLAIN,
        kind: "lesson",
        minutes: lesson?.estimatedMinutes || DEFAULT_LESSON_MINUTES,
        questions: null,
      };
    case "practice": {
      const questions = started ?? SET_PRACTICE_QUESTIONS;
      const minutes = toMinutes(questions * PRACTICE_MINUTES_PER_QUESTION);
      return { ...PLAIN, kind: "practice", minutes, questions };
    }
    case "trickster":
      return sizeQuestions("trickster", started ?? WEEKLY_TRICKSTER_QUESTIONS);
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
      total: sized.kind === "lesson" ? context.answerable : sized.questions,
    }),
    blockId: block?.id ?? null,
    canSkip: open && !required,
    hold,
    key: stop.key,
    lessonId: stop.lessonId,
    number: size?.number ?? null,
    planItemId: stop.planItemId,
    sessionId: block?.sessionId ?? null,
    status,
    summary: stop.kind === "lesson" ? (lesson?.description ?? null) : null,
    title: stop.kind === "lesson" ? (lesson?.title ?? stop.title) : null,
    wait: open && lesson?.writing ? "writing" : null,
  };
}
