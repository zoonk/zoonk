import { type LearningEventKind, type StudySessionBlock } from "@zoonk/db";
import {
  CHECKPOINT_LEDGER_KINDS,
  WEEKLY_TRICKSTER_LEDGER_KIND,
} from "../../checkpoints/_utils/checkpoint-results";
import { CAPSULE_LEDGER_KIND } from "../../milestones/award-milestones";
import { type BlockPayload } from "../block-payload";
import { BRAIN_POWER_BONUS, getAnswersEnergyDelta } from "../brain-power";
import { type SessionAnswer } from "./session-answers";

/** Full-review rows count as the real-conditions test replacing a mock excluded from the learner's plan. */
export const FULL_REVIEW_LEDGER_KIND = "fullReview";

export type BlockEvent = {
  brainPower: number;
  contentIds: Record<string, string>;
  correctAnswers: number;
  energyDelta: number;
  incorrectAnswers: number;
  kind: LearningEventKind;
  lessonKind: string;
  seconds: number;
  titleSnapshot: string | null;
};

export type BlockEventContext = {
  answers: readonly SessionAnswer[];
  /** Must match answers order. */
  points: readonly number[];
  /** Any per-capsule remainder belongs on the last ledger row. */
  brainPower: number;
  block: StudySessionBlock;
  payload: BlockPayload;
  seconds: number;
};

function countAnswers(answers: readonly SessionAnswer[]) {
  const correctAnswers = answers.filter((answer) => answer.isCorrect).length;
  const incorrectAnswers = answers.length - correctAnswers;

  return {
    correctAnswers,
    energyDelta: getAnswersEnergyDelta({ correct: correctAnswers, incorrect: incorrectAnswers }),
    incorrectAnswers,
  };
}

function getIds({ block, payload }: Pick<BlockEventContext, "block" | "payload">) {
  return {
    studySessionBlockId: block.id,
    studySessionId: block.sessionId,
    ...(payload.planItemId ? { planItemId: payload.planItemId } : {}),
  };
}

const MISTAKE_DRILLS_LEDGER_KIND = "mistakeDrills";

function getReviewRow(context: BlockEventContext, own: readonly SessionAnswer[]) {
  const { answers, points } = context;

  return {
    brainPower: answers.reduce(
      (sum, answer, index) => (own.includes(answer) ? sum + (points[index] ?? 0) : sum),
      0,
    ),
    ...countAnswers(own),
    kind: "review" as const,
    seconds: Math.floor((context.seconds * own.length) / Math.max(1, answers.length)),
  };
}

/**
 * One row per opened capsule and a separate row for mistake drills. The last capsule absorbs
 * the rounding remainder so the rows add up to the whole block.
 */
function getReviewEvents(context: BlockEventContext): [BlockEvent, ...BlockEvent[]] {
  const { answers, block, payload } = context;

  const capsules = payload.capsules.flatMap((capsule) => {
    const own = answers.filter(
      (answer) => answer.itemId && capsule.itemIds.includes(answer.itemId),
    );

    if (own.length === 0) {
      return [];
    }

    const row = getReviewRow(context, own);

    return [
      {
        ...row,
        brainPower: row.brainPower + BRAIN_POWER_BONUS.capsuleOpened,
        contentIds: {
          ...getIds({ block, payload }),
          ...(capsule.lessonId ? { lessonId: capsule.lessonId } : {}),
        },
        lessonKind: CAPSULE_LEDGER_KIND,
        titleSnapshot: capsule.title,
      },
    ];
  });

  const whole = {
    brainPower: context.brainPower,
    contentIds: getIds({ block, payload }),
    ...countAnswers(answers),
    kind: "review" as const,
    lessonKind: MISTAKE_DRILLS_LEDGER_KIND,
    seconds: context.seconds,
    titleSnapshot: payload.title,
  };

  if (capsules.length === 0) {
    return [whole];
  }

  const capsuleIds = new Set(payload.capsules.flatMap(({ itemIds }) => itemIds));
  const drillIds = new Set(payload.drills.flatMap(({ itemIds }) => itemIds));

  const drills = answers.filter(
    ({ itemId }) => itemId && drillIds.has(itemId) && !capsuleIds.has(itemId),
  );

  const drillRow = { ...whole, ...getReviewRow(context, drills) };

  const rest = (field: "brainPower" | "correctAnswers" | "incorrectAnswers" | "seconds") =>
    whole[field] - drillRow[field] - capsules.reduce((sum, event) => sum + event[field], 0);

  const [first, ...more] = capsules.map((event, index) => {
    if (index < capsules.length - 1) {
      return event;
    }

    const correctAnswers = event.correctAnswers + rest("correctAnswers");
    const incorrectAnswers = event.incorrectAnswers + rest("incorrectAnswers");

    return {
      ...event,
      brainPower: event.brainPower + rest("brainPower"),
      correctAnswers,
      energyDelta: getAnswersEnergyDelta({ correct: correctAnswers, incorrect: incorrectAnswers }),
      incorrectAnswers,
      seconds: event.seconds + rest("seconds"),
    };
  });

  return first ? [first, ...more, ...(drills.length > 0 ? [drillRow] : [])] : [whole];
}

function getCheckpointEvent(context: BlockEventContext): BlockEvent {
  const { answers, block, payload } = context;
  const checkpoint = payload.checkpoint;

  return {
    brainPower: context.brainPower,
    contentIds: getIds({ block, payload }),
    ...countAnswers(answers),
    kind: checkpoint?.mock ? "mock" : "checkpoint",
    lessonKind:
      checkpoint?.weeklyActivity === "trickster"
        ? WEEKLY_TRICKSTER_LEDGER_KIND
        : CHECKPOINT_LEDGER_KINDS[checkpoint?.kind ?? "weekly"],
    seconds: context.seconds,
    titleSnapshot: payload.title,
  };
}

function getPracticeKind(payload: BlockEventContext["payload"]): string {
  if (payload.extra) {
    return "extraPractice";
  }

  return payload.fullReview ? FULL_REVIEW_LEDGER_KIND : "practice";
}

export function getBlockEvents(context: BlockEventContext): [BlockEvent, ...BlockEvent[]] {
  if (context.block.kind === "review") {
    return getReviewEvents(context);
  }

  if (context.block.kind === "checkpoint") {
    return [getCheckpointEvent(context)];
  }

  return [
    {
      brainPower: context.brainPower,
      contentIds: getIds(context),
      ...countAnswers(context.answers),
      kind: "questions",
      lessonKind: getPracticeKind(context.payload),
      seconds: context.seconds,
      titleSnapshot: context.payload.title,
    },
  ];
}
