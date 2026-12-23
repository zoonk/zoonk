import { type StudySessionBlock } from "@zoonk/db";
import { type PathItem } from "../../plans/path/path-item";
import { getCloserKey } from "../../plans/path/path-stages";
import { getBlockItemIds } from "../../sessions/block-payload";
import { type HeldStart } from "../../sessions/next-hold-contract";
import { type GoalStop, type StopKind } from "../goal-next-contract";
import { type ActiveBlock } from "./path-facts";

export type StopLesson = { description: string; title: string; writing: boolean };

export type StopBlock = Pick<ActiveBlock, "estimatedMinutes" | "id" | "payload" | "sessionId"> &
  Pick<StudySessionBlock, "startedAt" | "status">;

export type StopProgress = { screens: number | null; answered: number };

const PLAIN: Omit<GoalStop, "key" | "kind"> = {
  answeredShare: 0,
  blockId: null,
  canSkip: true,
  characterName: null,
  closes: null,
  fullPaper: false,
  hold: null,
  lessonId: null,
  minutes: null,
  number: null,
  planItemId: null,
  practiceKey: null,
  questions: null,
  sessionId: null,
  stage: null,
  status: "todo",
  summary: null,
  title: null,
  wait: null,
};

type Work = { block: StopBlock | null; progress: StopProgress };

function getStartedQuestions(block: StopBlock | null): number | null {
  const count = block ? getBlockItemIds(block.payload).length : 0;
  return count > 0 ? count : null;
}

function isStarted(block: StopBlock | null): boolean {
  return block?.status === "active" && block.startedAt !== null;
}

function getShare({ answered, total }: { answered: number; total: number | null }): number {
  return total ? Math.min(1, answered / total) : 0;
}

function toWorkFields({ block, progress }: Work, total: number | null) {
  return {
    blockId: block?.id ?? null,
    sessionId: block?.sessionId ?? null,
    ...(isStarted(block) && {
      answeredShare: getShare({ answered: progress.answered, total }),
      status: "active" as const,
    }),
  };
}

const ITEM_STATUS = { done: "done", skipped: "skipped", testedOut: "known", todo: "todo" } as const;

export function toLessonStop({
  hold,
  item,
  key,
  lesson,
  lessonId,
  onlyLesson = false,
  title,
  ...work
}: Work & {
  hold: HeldStart | null;
  item: Pick<PathItem, "id" | "status"> | null;
  key: string;
  lesson: StopLesson | null;
  lessonId: string | null;
  /** The plan's only lesson left, which it keeps. */
  onlyLesson?: boolean;
  title: string;
}): GoalStop {
  const status = item ? ITEM_STATUS[item.status] : "todo";
  const over = status === "done" || status === "known";

  return {
    ...PLAIN,
    ...(over
      ? { answeredShare: 1, status }
      : { status, ...toWorkFields(work, work.progress.screens) }),
    canSkip: !over && lessonId !== null && !onlyLesson,
    hold,
    key,
    kind: "lesson",
    lessonId,
    planItemId: item?.id ?? null,
    summary: lesson?.description ?? null,
    title: lesson?.title ?? title,
    wait: !over && lesson?.writing ? "writing" : null,
  };
}

export function toCloserStop({
  callMinutes,
  characterName,
  closes,
  item,
  kind,
  ...work
}: Work & {
  callMinutes: number | null;
  characterName: string | null;
  closes: GoalStop["closes"];
  item: PathItem;
  kind: Extract<StopKind, "call" | "practice" | "trickster">;
}): GoalStop {
  const status = ITEM_STATUS[item.status];
  const over = status === "done" || status === "known";
  const questions = kind === "call" ? null : getStartedQuestions(work.block);
  const { key, practiceKey } = getCloserKey({ item, kind });

  return {
    ...PLAIN,
    ...(over ? { answeredShare: 1, status } : { status, ...toWorkFields(work, questions) }),
    canSkip: status === "todo",
    characterName: kind === "call" ? characterName : null,
    closes,
    key,
    kind,
    minutes: kind === "call" ? (work.block?.estimatedMinutes ?? callMinutes) : null,
    planItemId: item.id,
    practiceKey: over ? null : practiceKey,
    questions,
    stage: kind === "trickster" ? item.stage : null,
  };
}

export function toLongTaskStop({
  key,
  kind,
  size,
  ...work
}: Work & {
  key: string;
  kind: Extract<StopKind, "essay" | "mock" | "test">;
  size: {
    minutes: number | null;
    number: number | null;
    paper?: GoalStop["paper"];
    questions: number | null;
    summary?: string | null;
    title?: string | null;
  };
}): GoalStop {
  const questions =
    kind === "mock" ? size.questions : (getStartedQuestions(work.block) ?? size.questions);

  return {
    ...PLAIN,
    ...toWorkFields(work, questions),
    fullPaper: kind === "mock",
    key,
    kind,
    minutes: size.minutes ?? work.block?.estimatedMinutes ?? null,
    number: size.number,
    ...(size.paper && { paper: size.paper }),
    questions,
    summary: size.summary ?? null,
    title: size.title ?? null,
  };
}

export function toReviewFields({
  block,
  key,
  questions,
  status,
}: {
  block: Pick<StopBlock, "id" | "sessionId"> | null;
  key: string;
  questions: number | null;
  status: GoalStop["status"];
}): GoalStop {
  return {
    ...PLAIN,
    answeredShare: status === "done" ? 1 : 0,
    blockId: block?.id ?? null,
    canSkip: status !== "done",
    key,
    kind: "review",
    questions,
    sessionId: block?.sessionId ?? null,
    status,
  };
}

/** A stage's mistakes: a size only once started, since its mistakes are chosen then. */
export function toMistakesStop({
  answered,
  block,
  key,
}: {
  answered: number;
  block: Pick<StopBlock, "id" | "payload" | "sessionId"> | null;
  key: string;
}): GoalStop {
  const questions = block?.payload.mistakeIds.length || null;

  return {
    ...PLAIN,
    ...(block && {
      answeredShare: getShare({ answered, total: questions }),
      blockId: block.id,
      sessionId: block.sessionId,
      status: "active" as const,
    }),
    key,
    kind: "mistakes",
    questions,
  };
}
