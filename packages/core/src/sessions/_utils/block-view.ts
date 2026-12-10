import { type GoalKind, type StudySessionBlock } from "@zoonk/db";
import { type z } from "zod";
import {
  WEEKLY_TRICKSTER_QUESTIONS,
  getPlannedQuestions,
} from "../../checkpoints/checkpoint-rules";
import { getWritingAttemptId } from "../../exams/essays/_utils/writing-attempt-id";
import { type indexWritingTasks } from "../../exams/essays/_utils/writing-task-positions";
import {
  type GoalConnections,
  NO_CONNECTIONS,
  findGoalConnection,
} from "../../plans/goal-connections";
import { getBlockScreen, isOutsidePlanLesson } from "../block-identity";
import {
  type BlockCheckpoint,
  getBlockItemIds,
  isCallCheckpoint,
  readBlockPayload,
} from "../block-payload";
import { type studyBlockSchema, studyCheckpointSchema } from "../block-view-contract";
import { type BlockOutcome, EMPTY_OUTCOME, estimateBrainPower } from "../brain-power";

/** Planned blocks lack database ids until persistence. */
export type BlockViewInput = Pick<
  StudySessionBlock,
  | "brainPower"
  | "canDo"
  | "estimatedMinutes"
  | "kind"
  | "lessonId"
  | "payload"
  | "position"
  | "status"
  | "startedAt"
> & { id?: string };

type BlockView = Omit<z.infer<typeof studyBlockSchema>, "id">;

const LESSON_QUESTIONS_PER_MINUTE = 0.5;
const NO_SKILLS: ReadonlySet<string> = new Set();

function getEstimateOutcome(block: BlockViewInput): { outcome: BlockOutcome; questions: number } {
  const payload = readBlockPayload(block);
  const questions = getBlockItemIds(payload).length;

  if (block.kind === "learn") {
    const minutes = block.estimatedMinutes ?? 0;

    return {
      outcome: { ...EMPTY_OUTCOME, firstLessonCompletion: true },
      questions: Math.round(minutes * LESSON_QUESTIONS_PER_MINUTE),
    };
  }

  const checkpoint = payload.checkpoint ? { ...payload.checkpoint, passed: true } : null;

  return {
    outcome: { ...EMPTY_OUTCOME, capsulesOpened: payload.capsules.length, checkpoint },
    questions,
  };
}

function toViewCheckpoint({
  checkpoint,
  goalKind,
}: {
  checkpoint: BlockCheckpoint | null;
  goalKind: GoalKind | null;
}): BlockView["checkpoint"] {
  if (!checkpoint) {
    return null;
  }

  const {
    callLevel: _callLevel,
    callRegion: _callRegion,
    mockQuestions: _mockQuestions,
    ...view
  } = checkpoint;

  return studyCheckpointSchema.parse({ ...view, call: isCallCheckpoint({ checkpoint, goalKind }) });
}

function getBlockQuestions(
  block: BlockViewInput,
  checkpoint: BlockCheckpoint | null,
  items: number,
) {
  if (typeof checkpoint?.mockQuestions === "number") {
    return checkpoint.mockQuestions;
  }

  return checkpoint && !checkpoint.mock && checkpoint.passMark > 0 && block.startedAt === null
    ? getPlannedQuestions(
        items,
        checkpoint.weeklyActivity === "trickster" ? WEEKLY_TRICKSTER_QUESTIONS : undefined,
      )
    : items;
}

function getWritingFields({
  answeredAttemptIds,
  block,
  payload,
  savedWritingTasks,
  writingTasks,
}: {
  answeredAttemptIds?: ReadonlySet<string>;
  block: BlockViewInput;
  payload: ReturnType<typeof readBlockPayload>;
  savedWritingTasks?: ReadonlyMap<string, BlockView["writingTask"] | null>;
  writingTasks?: ReturnType<typeof indexWritingTasks>;
}): Pick<BlockView, "hasWritingDraft" | "writingAvailability" | "writingTask" | "writingUnit"> {
  const { writing } = payload;

  if (!writing) {
    return {};
  }

  const continuing = writing.admissionId && (block.status === "active" || block.startedAt === null);

  const [itemId] = payload.itemIds;
  const saved = itemId ? savedWritingTasks?.get(itemId) : undefined;
  const writingTask = saved === undefined ? writingTasks?.get(writing.taskKey) : saved;
  const hasDraftText = block.status !== "skipped" && Boolean(writing.draft?.text.trim());

  const hasWritingDraft =
    hasDraftText && writing.admissionId && itemId
      ? answeredAttemptIds &&
        !answeredAttemptIds.has(getWritingAttemptId({ admissionId: writing.admissionId, itemId }))
      : false;

  return {
    hasWritingDraft,
    ...(writingTask && { writingTask }),
    writingAvailability: { status: continuing ? "continue" : "available" },
    writingUnit: writing.unit,
  };
}

function getMistakeWork({
  block,
  mistakeIds,
  pendingMistakeMinutes,
}: {
  block: BlockViewInput;
  mistakeIds: readonly string[];
  pendingMistakeMinutes?: ReadonlyMap<string, number>;
}) {
  if (!pendingMistakeMinutes || mistakeIds.length === 0 || block.status !== "active") {
    return { estimatedMinutes: block.estimatedMinutes ?? 0, mistakeQuestions: mistakeIds.length };
  }

  const remaining = mistakeIds.flatMap((id) => pendingMistakeMinutes.get(id) ?? []);

  return {
    estimatedMinutes: Math.ceil(remaining.reduce((sum, minutes) => sum + minutes, 0)),
    mistakeQuestions: remaining.length,
  };
}

function getAnsweredCount({
  answeredAttemptIds,
  answeredItemIds,
  itemIds,
  payload,
}: {
  answeredAttemptIds?: ReadonlySet<string>;
  answeredItemIds: ReadonlySet<string>;
  itemIds: readonly string[];
  payload: ReturnType<typeof readBlockPayload>;
}): number {
  const covered =
    payload.sayIt?.attemptId && answeredAttemptIds?.has(payload.sayIt.attemptId)
      ? new Set([...answeredItemIds, ...payload.sayIt.replacesItemIds])
      : answeredItemIds;

  return payload.checkpoint?.weeklyActivity === "trickster"
    ? payload.checkpointAnswers.length
    : itemIds.filter((id) => covered.has(id)).length;
}

export function toBlockView({
  answeredAttemptIds,
  answeredItemIds,
  block,
  blockedTestOutChapters = NO_SKILLS,
  goalConnections = NO_CONNECTIONS,
  goalKind,
  oftenTestedSkillIds = NO_SKILLS,
  pendingMistakeMinutes,
  savedWritingTasks,
  subject = null,
  writingTasks,
}: {
  answeredAttemptIds?: ReadonlySet<string>;
  answeredItemIds: ReadonlySet<string>;
  block: BlockViewInput;
  blockedTestOutChapters?: ReadonlySet<string>;
  /** A narrow goal's sentences on what each skill settles in its question; empty for other goals. */
  goalConnections?: GoalConnections;
  goalKind: GoalKind | null;
  /** The exam goal's skills its board asks a lot; empty for other goals. */
  oftenTestedSkillIds?: ReadonlySet<string>;
  pendingMistakeMinutes?: ReadonlyMap<string, number>;
  savedWritingTasks?: ReadonlyMap<string, BlockView["writingTask"] | null>;
  subject?: string | null;
  writingTasks?: ReturnType<typeof indexWritingTasks>;
}): BlockView {
  const payload = readBlockPayload(block);
  const itemIds = getBlockItemIds(payload);

  const teaches = block.kind === "learn" || block.kind === "practice" || block.kind === "produce";

  const { estimatedMinutes, mistakeQuestions } = getMistakeWork({
    block,
    mistakeIds: payload.mistakeIds,
    pendingMistakeMinutes,
  });

  return {
    answered: getAnsweredCount({ answeredAttemptIds, answeredItemIds, itemIds, payload }),
    areaId: payload.areaId,
    areas: payload.areas,
    brainPower: block.brainPower,
    canDo: block.canDo,
    canTestOut:
      block.kind === "learn" &&
      !isOutsidePlanLesson(payload) &&
      payload.chapterId !== null &&
      !blockedTestOutChapters.has(payload.chapterId),
    capsules: payload.capsules.map((capsule) => ({
      format: capsule.format,
      key: capsule.key,
      lessonId: capsule.lessonId,
      opened: capsule.itemIds.some((id) => answeredItemIds.has(id)),
      questions: capsule.itemIds.length,
      title: capsule.title,
    })),
    chapterId: payload.chapterId,
    checkpoint: toViewCheckpoint({ checkpoint: payload.checkpoint, goalKind }),
    estimatedBrainPower: estimateBrainPower(getEstimateOutcome(block)),
    estimatedMinutes,
    fullReview: payload.fullReview,
    goalConnection:
      block.kind === "learn"
        ? findGoalConnection({ connections: goalConnections, skillIds: payload.skillIds })
        : null,
    kind: block.kind,
    lesson: null,
    lessonId: block.lessonId,
    maps: payload.maps,
    mistakesOnly:
      block.kind === "practice" && payload.drills.length > 0 && payload.itemIds.length === 0,
    netScored: payload.netScored,
    oftenTested: teaches && payload.skillIds.some((skillId) => oftenTestedSkillIds.has(skillId)),
    opensInPlayer: false,
    patternId: payload.patternId,
    planItemId: payload.planItemId,
    planItemKey: payload.planItemKey,
    position: block.position,
    questions: getBlockQuestions(block, payload.checkpoint, itemIds.length + mistakeQuestions),
    refresh: payload.refresh,
    reinforcement: payload.reinforcement,
    returning: payload.returning,
    screen: getBlockScreen({
      ...block,
      mistakesPractice: payload.mistakeIds.length > 0,
      patternId: payload.patternId,
    }),
    status: block.status,
    subject,
    title: payload.title ?? payload.capsules[0]?.title ?? null,
    topics: payload.topics,
    ...getWritingFields({ answeredAttemptIds, block, payload, savedWritingTasks, writingTasks }),
  };
}
