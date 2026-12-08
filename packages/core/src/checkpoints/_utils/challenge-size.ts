import { type StudySessionBlock } from "@zoonk/db";
import "server-only";
import { getExamAreaColor } from "../../exams/exam-area-colors";
import { countFinishedMocksBefore } from "../../exams/mocks/_utils/mock-number";
import { loadMockPace } from "../../exams/mocks/_utils/mock-pace";
import { getMock } from "../../exams/mocks/get-mock";
import { estimateMockMinutes } from "../../exams/mocks/mock-estimate";
import { readMockWrittenParts } from "../../exams/mocks/mock-left-out";
import { CHECKPOINT_CALL_BLOCK_MINUTES } from "../../language/conversations/conversation-rules";
import { readLearnerExamContent } from "../../library/exams/words/learner-exam";
import { getWeeklyActivity } from "../../plans/_utils/selected-item-contract";
import { WEEKLY_CHECKPOINT_MINUTES } from "../../plans/planner/plan-days";
import { parsePlanGraph } from "../../plans/planner/plan-state";
import { countAskableQuestions } from "../../sessions/_utils/askable-questions";
import { readBlockPayload } from "../../sessions/block-payload";
import { type ChallengeSection, type ChallengeView } from "../challenge-contract";
import { getCheckpointMinutes } from "../checkpoint-minutes";
import {
  CHECKPOINT_QUESTIONS,
  WEEKLY_TRICKSTER_QUESTIONS,
  getPlannedQuestions,
} from "../checkpoint-rules";
import { getOfferQuestions, readBossOffer } from "./challenge-offer";
import { loadMockCard } from "./mock-card";
import { type ChallengeBlock, type OwnedChallenge } from "./owned-challenge";

type ChallengeSize = {
  preparing: boolean;
  estimatedMinutes: number | null;
  fullLength: boolean;
  minutes: number | null;
  written: ChallengeView["written"];
  leftOut: ChallengeView["leftOut"];
  netScored: boolean;
  number: number | null;
  questions: number | null;
  sections: ChallengeSection[];
  startTime: string | null;
  timeZone: string | null;
};

async function loadMockSize({
  block,
  challenge,
}: {
  block: ChallengeBlock | null;
  challenge: OwnedChallenge;
}): Promise<ChallengeSize> {
  const [fixed, pace] = await Promise.all([
    block && block.status !== "pending" ? getMock(block.id) : null,
    loadMockPace(challenge.goal.examBlueprintId),
  ]);

  if (fixed?.status === "ready") {
    const { mock } = fixed;

    const written = readMockWrittenParts({
      day: mock.day,
      essays: mock.sections.reduce((sum, section) => sum + section.essays, 0),
      fullLength: mock.fullLength,
      structure: challenge.goal.examBlueprint
        ? readLearnerExamContent(challenge.goal.examBlueprint).structure
        : null,
    });

    return {
      estimatedMinutes: estimateMockMinutes({ ...mock, pace, written }),
      fullLength: mock.fullLength,
      leftOut: mock.leftOut,
      minutes: mock.minutes,
      netScored: mock.scoring === "net",
      number: mock.number,
      preparing: false,
      questions: mock.questions,
      sections: mock.sections.flatMap(({ colorKey, index, minutes, name, questions, tools }) =>
        questions > 0 ? [{ colorKey, index, minutes, name, questions, tools }] : [],
      ),
      startTime: mock.startTime,
      timeZone: mock.timeZone,
      written,
    };
  }

  const { goal, item, today } = challenge;

  const colorFor = getExamAreaColor({
    graph: parsePlanGraph(challenge.plan.graph),
    structure: goal.examBlueprint ? readLearnerExamContent(goal.examBlueprint).structure : null,
  });

  const [card, finished] = await Promise.all([
    loadMockCard({ blueprint: goal.examBlueprint, date: item.scheduledFor ?? today, goal, today }),
    countFinishedMocksBefore({ goalId: goal.id }),
  ]);

  return {
    estimatedMinutes: estimateMockMinutes({
      minutes: card.conditions.timeLimitMinutes,
      pace,
      questions: card.conditions.questions,
      sections: card.conditions.sections,
      written: card.conditions.written,
    }),
    fullLength: card.conditions.fullLength,
    leftOut: card.conditions.leftOut,
    minutes: card.conditions.timeLimitMinutes,
    netScored: card.conditions.netScoring,
    number: finished + 1,
    preparing: card.preparing,
    questions: card.conditions.questions,
    sections: card.conditions.sections.flatMap(({ minutes, name, questions, tools }, index) =>
      minutes && questions
        ? [{ colorKey: name ? colorFor(name) : null, index, minutes, name, questions, tools }]
        : [],
    ),
    startTime: card.startTime,
    timeZone: card.startTime ? card.timeZone : null,
    written: card.conditions.written,
  };
}

async function loadCheckpointSize(block: ChallengeBlock): Promise<ChallengeSize> {
  const payload = readBlockPayload(block);
  const itemIds = payload.itemIds;

  if (block.status === "active") {
    return getCheckpointSize(
      await countAskableQuestions({
        answeredItemIds: payload.checkpointAnswers.map((answer) => answer.itemId),
        itemIds,
      }),
    );
  }

  return getCheckpointSize(
    getPlannedQuestions(
      itemIds.length,
      payload.checkpoint?.weeklyActivity === "trickster" ? WEEKLY_TRICKSTER_QUESTIONS : undefined,
    ),
  );
}

function getCheckpointSize(questions: number | null): ChallengeSize {
  const minutes = questions === null ? null : getCheckpointMinutes(questions);

  return {
    estimatedMinutes: minutes,
    fullLength: false,
    leftOut: [],
    minutes,
    netScored: false,
    number: null,
    preparing: false,
    questions,
    sections: [],
    startTime: null,
    timeZone: null,
    written: [],
  };
}

const CALL_SIZE: ChallengeSize = {
  ...getCheckpointSize(CHECKPOINT_QUESTIONS),
  estimatedMinutes: CHECKPOINT_CALL_BLOCK_MINUTES,
  minutes: CHECKPOINT_CALL_BLOCK_MINUTES,
  questions: 0,
};

export function loadChallengeSize({
  block,
  call,
  challenge,
  plannedBlock,
}: {
  block: ChallengeBlock | null;
  call: boolean;
  challenge: OwnedChallenge;
  plannedBlock?: Pick<StudySessionBlock, "estimatedMinutes" | "payload"> | null;
}): ChallengeSize | Promise<ChallengeSize> {
  if (challenge.item.kind === "mock") {
    return loadMockSize({ block, challenge });
  }

  if (call) {
    return CALL_SIZE;
  }

  if (plannedBlock) {
    const payload = readBlockPayload(plannedBlock);

    const questions = getPlannedQuestions(
      payload.itemIds.length,
      payload.checkpoint?.weeklyActivity === "trickster" ? WEEKLY_TRICKSTER_QUESTIONS : undefined,
    );

    const minutes = plannedBlock.estimatedMinutes;
    return { ...getCheckpointSize(questions), estimatedMinutes: minutes, minutes };
  }

  return block ? loadCheckpointSize(block) : getOfferSize(challenge);
}

function getOfferSize(challenge: OwnedChallenge): ChallengeSize {
  if (getWeeklyActivity(challenge.item) === "trickster") {
    const size = getCheckpointSize(WEEKLY_TRICKSTER_QUESTIONS);

    return {
      ...size,
      estimatedMinutes: WEEKLY_CHECKPOINT_MINUTES,
      minutes: WEEKLY_CHECKPOINT_MINUTES,
    };
  }

  const offer = readBossOffer(challenge);
  const questions = getOfferQuestions(offer);

  if (questions === null) {
    return getCheckpointSize(null);
  }

  const minutes = offer?.waiting ? 0 : (offer?.minutes ?? 0);
  return { ...getCheckpointSize(questions), estimatedMinutes: minutes, minutes };
}
