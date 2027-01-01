import { type StudySessionBlock } from "@zoonk/db";
import { type LessonCover } from "../../library/lessons/lesson-covers";
import { type PathItem } from "../../plans/path/path-item";
import { getBlockItemIds } from "../../sessions/block-payload";
import { type HeldStart } from "../../sessions/next-hold-contract";
import { type GoalStop, type StopKind } from "../goal-next-contract";
import { type ActiveBlock } from "./path-facts";
import { canSkipCloser } from "./shown-block";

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
  line: null,
  minutes: null,
  number: null,
  picture: null,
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
  canSkip,
  canSkipTopic = false,
  hold,
  item,
  key,
  lesson,
  lessonId,
  title,
  ...work
}: Work & {
  canSkip: boolean;
  canSkipTopic?: boolean;
  hold: HeldStart | null;
  item: Pick<PathItem, "id" | "status"> | null;
  key: string;
  lesson: LessonCover | null;
  lessonId: string | null;
  title: string;
}): GoalStop {
  const status = item ? ITEM_STATUS[item.status] : "todo";
  const over = status === "done" || status === "known";

  return {
    ...PLAIN,
    ...(over
      ? { answeredShare: 1, status }
      : { status, ...toWorkFields(work, work.progress.screens) }),
    canSkip,
    ...(canSkipTopic && { canSkipTopic }),
    hold,
    key,
    kind: "lesson",
    lessonId,
    line: lesson?.line ?? null,
    picture: lesson?.picture ?? null,
    planItemId: item?.id ?? null,
    summary: lesson?.description ?? null,
    title: lesson?.title ?? title,
    wait: !over && lesson?.writing ? "writing" : null,
  };
}

export function toCloserStop({
  callMinutes,
  characterName,
  item,
  kind,
  line,
  stageNumber,
  ...work
}: Work & {
  callMinutes: number | null;
  characterName: string | null;
  item: PathItem;
  kind: Extract<StopKind, "call" | "practice" | "trickster">;
  /** A call's situation. */
  line: string | null;
  /** The stage it follows. */
  stageNumber: number | null;
}): GoalStop {
  const status = ITEM_STATUS[item.status];
  const over = status === "done" || status === "known";
  const questions = kind === "call" ? null : getStartedQuestions(work.block);

  return {
    ...PLAIN,
    ...(over ? { answeredShare: 1, status } : { status, ...toWorkFields(work, questions) }),
    canSkip: canSkipCloser(item),
    characterName: kind === "call" ? characterName : null,
    closes: "stage",
    key: item.key,
    kind,
    line,
    minutes: kind === "call" ? (work.block?.estimatedMinutes ?? callMinutes) : null,
    planItemId: item.id,
    questions,
    stage: kind === "trickster" ? stageNumber : null,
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
  easier = false,
  key,
  questions,
  status,
}: {
  block: Pick<StopBlock, "id" | "sessionId"> | null;
  /** The round the learner asked for when lessons felt too hard. */
  easier?: boolean;
  key: string;
  questions: number | null;
  status: GoalStop["status"];
}): GoalStop {
  return {
    ...PLAIN,
    answeredShare: status === "done" ? 1 : 0,
    blockId: block?.id ?? null,
    canSkip: status !== "done",
    ...(easier && { easier }),
    key,
    kind: "review",
    questions,
    sessionId: block?.sessionId ?? null,
    status,
  };
}

export function toMistakesStop({
  answered,
  block,
  key,
  questions,
}: {
  answered: number;
  block: Pick<StopBlock, "id" | "sessionId"> | null;
  key: string;
  questions: number;
}): GoalStop {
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
