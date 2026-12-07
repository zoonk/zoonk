import { type GoalKind, type StudySessionBlock } from "@zoonk/db";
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
import {
  type BlockCheckpoint,
  getBlockItemIds,
  isCallCheckpoint,
  readBlockPayload,
} from "../block-payload";
import { studyCheckpointSchema } from "../block-view-contract";
import { getStoredBlockWait } from "../block-wait";
import { type BlockOutcome, EMPTY_OUTCOME, estimateBrainPower } from "../brain-power";
import { getBlockScreen, isOutsidePlanLesson } from "../day-block";
import { type DayBlockView } from "../day-view";
import { getBlockSkip, getProtectedBlockAnswer } from "./block-skip";
import { getPracticeNumber } from "./practice-number";

/** Planned blocks lack database ids until persistence. */
export type DayBlockInput = Pick<
  StudySessionBlock,
  | "brainPower"
  | "canDo"
  | "estimatedMinutes"
  | "kind"
  | "lessonId"
  | "payload"
  | "position"
  | "status"
> & { id?: string };

const LESSON_QUESTIONS_PER_MINUTE = 0.5;
const NO_SKILLS: ReadonlySet<string> = new Set();

function getEstimateOutcome(block: DayBlockInput): { outcome: BlockOutcome; questions: number } {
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
}): DayBlockView["checkpoint"] {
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
  block: DayBlockInput,
  checkpoint: BlockCheckpoint | null,
  items: number,
) {
  if (typeof checkpoint?.mockQuestions === "number") {
    return checkpoint.mockQuestions;
  }

  return checkpoint && !checkpoint.mock && checkpoint.passMark > 0 && block.status === "pending"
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
  block: DayBlockInput;
  payload: ReturnType<typeof readBlockPayload>;
  savedWritingTasks?: ReadonlyMap<string, DayBlockView["writingTask"] | null>;
  writingTasks?: ReturnType<typeof indexWritingTasks>;
}): Pick<DayBlockView, "hasWritingDraft" | "writingAvailability" | "writingTask" | "writingUnit"> {
  const { writing } = payload;

  if (!writing) {
    return { writingAvailability: undefined };
  }

  const continuing =
    writing.admissionId && (block.status === "active" || block.status === "pending");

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
  block: DayBlockInput;
  mistakeIds: readonly string[];
  pendingMistakeMinutes?: ReadonlyMap<string, number>;
}) {
  if (
    !pendingMistakeMinutes ||
    mistakeIds.length === 0 ||
    (block.status !== "active" && block.status !== "pending")
  ) {
    return { estimatedMinutes: block.estimatedMinutes ?? 0, mistakeQuestions: mistakeIds.length };
  }

  const remaining = mistakeIds.flatMap((id) => pendingMistakeMinutes.get(id) ?? []);

  return {
    estimatedMinutes: Math.ceil(remaining.reduce((sum, minutes) => sum + minutes, 0)),
    mistakeQuestions: remaining.length,
  };
}

function getSkipFields({
  answeredAttemptIds,
  answeredItemIds,
  block,
  dayOpen,
  goalKind,
  itemIds,
  payload,
}: {
  answeredAttemptIds?: ReadonlySet<string>;
  answeredItemIds: ReadonlySet<string>;
  block: DayBlockInput;
  dayOpen: boolean;
  goalKind: GoalKind | null;
  itemIds: readonly string[];
  payload: ReturnType<typeof readBlockPayload>;
}) {
  const target = getProtectedBlockAnswer({ kind: block.kind, payload });

  const hasProtectedAnswer =
    target !== null &&
    ("attemptId" in target
      ? (answeredAttemptIds?.has(target.attemptId) ?? false)
      : target.itemIds.some((id) => answeredItemIds.has(id)));

  const covered =
    payload.sayIt?.attemptId && answeredAttemptIds?.has(payload.sayIt.attemptId)
      ? new Set([...answeredItemIds, ...payload.sayIt.replacesItemIds])
      : answeredItemIds;

  return {
    answered:
      payload.checkpoint?.weeklyActivity === "trickster"
        ? payload.checkpointAnswers.length
        : itemIds.filter((id) => covered.has(id)).length,
    skip: getBlockSkip({ block, dayOpen, goalKind, hasProtectedAnswer, payload }),
    skipRevision: payload.skipRevision ?? null,
  };
}

export function toDayBlockView({
  answeredAttemptIds,
  answeredItemIds,
  block,
  blocks,
  blockedTestOutChapters = NO_SKILLS,
  dayOpen = true,
  goalConnections = NO_CONNECTIONS,
  goalKind,
  oftenTestedSkillIds = NO_SKILLS,
  pendingMistakeMinutes,
  savedWritingTasks,
  preparing = false,
  subject = null,
  writingTasks,
  subjectExtra,
}: {
  answeredAttemptIds?: ReadonlySet<string>;
  answeredItemIds: ReadonlySet<string>;
  block: DayBlockInput;
  /** The whole day, which a block's wait and a practice's number depend on. */
  blocks: readonly DayBlockInput[];
  blockedTestOutChapters?: ReadonlySet<string>;
  dayOpen?: boolean;
  /** A narrow goal's sentences on what each skill settles in its question; empty for other goals. */
  goalConnections?: GoalConnections;
  goalKind: GoalKind | null;
  /** The exam goal's skills its board asks a lot; empty for other goals. */
  oftenTestedSkillIds?: ReadonlySet<string>;
  pendingMistakeMinutes?: ReadonlyMap<string, number>;
  savedWritingTasks?: ReadonlyMap<string, DayBlockView["writingTask"] | null>;
  preparing?: boolean;
  subject?: string | null;
  writingTasks?: ReturnType<typeof indexWritingTasks>;
  subjectExtra?: DayBlockView["subjectExtra"];
}): DayBlockView {
  const payload = readBlockPayload(block);
  const itemIds = getBlockItemIds(payload);

  const skip = getSkipFields({
    answeredAttemptIds,
    answeredItemIds,
    block,
    dayOpen,
    goalKind,
    itemIds,
    payload,
  });

  const teaches = block.kind === "learn" || block.kind === "practice" || block.kind === "produce";

  const { estimatedMinutes, mistakeQuestions } = getMistakeWork({
    block,
    mistakeIds: payload.mistakeIds,
    pendingMistakeMinutes,
  });

  return {
    answered: skip.answered,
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
    extra: payload.extra,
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
    ...(payload.mockPreparationReview && { mockPreparationReview: true }),
    netScored: payload.netScored,
    oftenTested: teaches && payload.skillIds.some((skillId) => oftenTestedSkillIds.has(skillId)),
    opensInPlayer: false,
    patternId: payload.patternId,
    planItemId: payload.planItemId,
    planItemKey: payload.planItemKey,
    position: block.position,
    practiceNumber: getPracticeNumber({ block, blocks }),
    preparing,
    questions: getBlockQuestions(block, payload.checkpoint, itemIds.length + mistakeQuestions),
    refresh: payload.refresh,
    reinforcement: payload.reinforcement,
    returning: payload.returning,
    screen: getBlockScreen({
      ...block,
      mistakesPractice: payload.mistakeIds.length > 0,
      patternId: payload.patternId,
    }),
    skip: skip.skip,
    skipRevision: skip.skipRevision,
    status: block.status,
    subject,
    subjectExtra,
    title: payload.title ?? payload.capsules[0]?.title ?? null,
    topics: payload.topics,
    waitReason: getStoredBlockWait({ block, blocks }),
    weakest: payload.weakest,
    ...getWritingFields({ answeredAttemptIds, block, payload, savedWritingTasks, writingTasks }),
  };
}
