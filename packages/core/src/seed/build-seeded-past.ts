import { type Goal, prisma } from "@zoonk/db";
import "server-only";
import { type PastCheckpoint, type SeededPast } from "@zoonk/db/prisma/seed";
import { MS_PER_MINUTE, MS_PER_SECOND } from "@zoonk/utils/date";
import { getDateInTimeZone, getHourInTimeZone } from "@zoonk/utils/time-zone";
import {
  listCheckpointQuestions,
  loadCheckpointCandidates,
} from "../checkpoints/_utils/checkpoint-candidates";
import {
  getPassMark,
  hasPassedCheckpoint,
  selectCheckpointItems,
} from "../checkpoints/checkpoint-rules";
import { readExamPicks } from "../exams/choices/exam-choices";
import { loadAnytimeMockSetup } from "../exams/mocks/_utils/anytime-mock-setup";
import { loadSkillAreas } from "../exams/mocks/_utils/mock-candidates";
import { toPlannedConditions } from "../exams/mocks/_utils/mock-conditions";
import { gradeMockItem } from "../exams/mocks/_utils/mock-item-grading";
import { type MockItem, loadMockItems } from "../exams/mocks/_utils/mock-items";
import { getAskedItemIds } from "../exams/mocks/_utils/mock-sections";
import { planFromBank } from "../exams/mocks/_utils/plan-from-bank";
import { readMockStructure, readUnpickedChoices } from "../exams/mocks/_utils/read-mock-structure";
import { type GradedMockAnswer, analyzeMock } from "../exams/mocks/mock-analysis";
import { type MockAnswer } from "../exams/mocks/mock-answer-contract";
import { type MockConditions } from "../exams/mocks/mock-contract";
import { getPlannedItemIds } from "../exams/mocks/mock-plan";
import { getItemMarking } from "../exams/scoring/mock-points";
import { getPickOutcome } from "../exams/scoring/partial-credit";
import { loadGoalPlan } from "../learner/_utils/goal-skill-graph";
import { loadSkillHistory } from "../learner/_utils/skill-answer-history";
import { loadLearnerBlueprint } from "../library/exams/words/learner-exam";
import { inferMistakeCause } from "../mistakes/mistake-cause";
import { type MistakeSnapshot } from "../mistakes/mistake-snapshot";
import { getStudyAnswerEvidence } from "../sessions/_utils/record-study-answer";
import { gradeSessionAnswer, parseSessionItem } from "../sessions/_utils/session-items";
import { readBlockPayload, toBlockPayload } from "../sessions/block-payload";

const SECONDS_PER_MINUTE = 60;

const MOCK_TIME_USED = 0.85;

function isRightAt({ correct, index, total }: { correct: number; index: number; total: number }) {
  const wrong = total - correct;
  return Math.floor(((index + 1) * wrong) / total) === Math.floor((index * wrong) / total);
}

function scaleCorrect({ asked, checkpoint }: { asked: number; checkpoint: PastCheckpoint }) {
  return checkpoint.total > 0 ? Math.round((checkpoint.correct / checkpoint.total) * asked) : 0;
}

function localFields(date: Date, timeZone: string) {
  const localDate = getDateInTimeZone({ date, timeZone });
  return { hour: getHourInTimeZone({ date, timeZone }), localDate, weekday: localDate.getUTCDay() };
}

function answerMoments(checkpoint: PastCheckpoint, count: number): Date[] {
  const step = (checkpoint.completedAt.getTime() - checkpoint.startedAt.getTime()) / (count + 1);

  return Array.from(
    { length: count },
    (_, index) => new Date(checkpoint.startedAt.getTime() + step * (index + 1)),
  );
}

function toDuelAnswer({
  blockId,
  isRight,
  item,
}: {
  blockId: string;
  isRight: boolean;
  item: Parameters<typeof parseSessionItem>[0];
}) {
  const question = parseSessionItem(item);

  if (!question) {
    return null;
  }

  const unknown = gradeSessionAnswer({ answer: { dontKnow: true }, blockId, item: question });

  return isRight
    ? gradeSessionAnswer({ answer: unknown.correctAnswer, blockId, item: question })
    : unknown;
}

type SeededAnswer = {
  durationMs: number;
  /** A wrong answer; a blank gets no cause. */
  missed: boolean;
  recorded: Record<string, unknown>;
  skillId: string | null;
  snapshot: MistakeSnapshot;
  timeLimitMs?: number | null;
};

/** The cause core's notebook gives each miss, from the learner's history before the checkpoint. */
async function inferCauses({ answers, userId }: { answers: SeededAnswer[]; userId: string }) {
  const missed = [
    ...new Set(answers.filter((answer) => answer.missed).map((answer) => answer.skillId)),
  ];

  const histories = new Map(
    await Promise.all(
      missed.map(
        async (skillId) =>
          [skillId, await loadSkillHistory({ skillId, transaction: prisma, userId })] as const,
      ),
    ),
  );

  return answers.map((answer) => {
    const history = histories.get(answer.skillId);

    if (!answer.missed || !history) {
      return null;
    }

    return inferMistakeCause({
      dontKnow: answer.recorded.dontKnow === true,
      durationMs: answer.durationMs,
      misconception: answer.snapshot.misconception,
      questionText: answer.snapshot.question,
      recentSkillAnswers: history.recent,
      skillState: history.before?.state ?? "new",
      timeLimitMs: answer.timeLimitMs,
    });
  });
}

function getSeconds(checkpoint: Pick<PastCheckpoint, "completedAt" | "startedAt">): number {
  return Math.round(
    (checkpoint.completedAt.getTime() - checkpoint.startedAt.getTime()) / MS_PER_SECOND,
  );
}

async function fillBoss({
  checkpoint,
  goal,
  past,
}: {
  checkpoint: PastCheckpoint;
  goal: Goal;
  past: SeededPast;
}): Promise<void> {
  const item = checkpoint.planItemId
    ? await prisma.planItem.findUnique({ where: { id: checkpoint.planItemId } })
    : null;

  if (!item) {
    return;
  }

  const plan = await loadGoalPlan(goal.id);

  const skillIds = plan.skills
    .filter((skill) => skill.phase === item.phase)
    .map((skill) => skill.id);

  const candidates = await loadCheckpointCandidates({
    examBlueprintId: goal.examBlueprintId,
    skillIds,
    userId: goal.userId,
  });

  const itemIds = selectCheckpointItems({ candidates, skillIds }).slice(0, checkpoint.total);
  const rows = await prisma.item.findMany({ where: { id: { in: itemIds } } });
  const byId = new Map(rows.map((row) => [row.id, row]));
  const asked = itemIds.flatMap((id) => byId.get(id) ?? []);
  const correct = scaleCorrect({ asked: asked.length, checkpoint });

  const graded = asked.flatMap((row, index) => {
    const isRight = isRightAt({ correct, index, total: asked.length });
    const answer = toDuelAnswer({ blockId: checkpoint.blockId, isRight, item: row });
    return answer ? [{ answer, row }] : [];
  });

  const ended = await past.settle(checkpoint, {
    correct: graded.filter(({ answer }) => answer.isCorrect).length,
    seconds: Math.round((getSeconds(checkpoint) * graded.length) / Math.max(checkpoint.total, 1)),
    total: graded.length,
  });

  const moments = answerMoments(ended, graded.length);
  const durationMs = Math.round((getSeconds(ended) * MS_PER_SECOND) / Math.max(graded.length, 1));

  const [block, progress, future] = await Promise.all([
    prisma.studySessionBlock.findUniqueOrThrow({ where: { id: checkpoint.blockId } }),
    prisma.userProgress.findUniqueOrThrow({ where: { userId: goal.userId } }),
    prisma.learningEvent.aggregate({
      _sum: { brainPower: true },
      where: { endedAt: { gt: ended.completedAt }, userId: goal.userId },
    }),
  ]);

  const after = Number(progress.totalBrainPower) - (future._sum.brainPower ?? 0);

  const payload = readBlockPayload(block);

  const causes = await inferCauses({
    answers: graded.map(({ answer, row }) => ({
      durationMs,
      missed: !answer.isCorrect,
      recorded: answer.recorded,
      skillId: row.skillId,
      snapshot: answer.snapshot,
    })),
    userId: goal.userId,
  });

  await Promise.all([
    prisma.attempt.createMany({
      data: graded.map(({ answer, row }, index) => {
        const answeredAt = moments[index] ?? ended.completedAt;

        return {
          answer: answer.recorded,
          answeredAt,
          cause: causes[index] ?? null,
          durationMs,
          evidence: getStudyAnswerEvidence({ blank: false, placement: false }),
          fromLesson: false,
          isCorrect: answer.isCorrect,
          itemId: row.id,
          skillId: row.skillId,
          studySessionId: checkpoint.sessionId,
          userId: goal.userId,
          ...localFields(answeredAt, goal.timezone ?? "UTC"),
        };
      }),
    }),
    prisma.studySessionBlock.update({
      data: {
        payload: toBlockPayload({
          ...payload,
          checkpoint: payload.checkpoint && {
            ...payload.checkpoint,
            passMark: getPassMark(graded.length),
          },
          itemIds: graded.map(({ row }) => row.id),
          milestoneReward: {
            bossWon: hasPassedCheckpoint({
              correct: ended.correct,
              passMark: getPassMark(ended.total),
            }),
            brainPower: { after, before: after - block.brainPower },
          },
          skillIds,
        }),
      },
      where: { id: checkpoint.blockId },
    }),
  ]);
}

function listPicks(item: MockItem): MockAnswer[] {
  if (item.format === "multipleChoice") {
    return item.content.options.map((_, selectedIndex) => ({ selectedIndex }));
  }

  return item.format === "trueFalse" ? [{ isTrue: true }, { isTrue: false }] : [];
}

function pickAnswer({
  conditions,
  isRight,
  item,
  mockId,
}: {
  conditions: MockConditions;
  isRight: boolean;
  item: MockItem;
  mockId: string;
}): MockAnswer | null {
  return (
    listPicks(item).find(
      (answer) =>
        gradeMockItem({ answer, item, mock: { conditions, id: mockId } }).isCorrect === isRight,
    ) ?? null
  );
}

async function answerMock({
  areas,
  checkpoint,
  conditions,
  correct,
  durationMs,
  questions,
  skillIds,
}: {
  areas: ReadonlyMap<string, string>;
  checkpoint: PastCheckpoint;
  conditions: MockConditions;
  correct: number;
  durationMs: number;
  questions: readonly { item: MockItem; section: number }[];
  skillIds: readonly string[];
}) {
  const skills = await prisma.skill.findMany({ where: { id: { in: [...skillIds] } } });
  const skillNames = new Map(skills.map((skill) => [skill.id, skill.name]));

  return questions.map(({ item, section }, index) => {
    const isRight = isRightAt({ correct, index, total: questions.length });
    const answer = pickAnswer({ conditions, isRight, item, mockId: checkpoint.mockExamId });

    const grade = gradeMockItem({ answer, item, mock: { conditions, id: checkpoint.mockExamId } });

    const result: GradedMockAnswer = {
      area: areas.get(item.skillId) ?? null,
      credit: grade.credit,
      durationMs,
      flagged: false,
      irtItem: item.irt,
      marking: getItemMarking({ conditions, itemId: item.id }),
      outcome: getPickOutcome({ answered: grade.answered, credit: grade.credit }),
      section,
      skill: { id: item.skillId, name: skillNames.get(item.skillId) ?? "" },
      timedOut: false,
    };

    return { answer, grade, item, result };
  });
}

/** A finished mock's answers count as the learner's own, as the mock's finish marks them. */
async function writeMockAttempts({
  checkpoint,
  durationMs,
  ended,
  goal,
  graded,
  timeLimitMs,
}: {
  checkpoint: PastCheckpoint;
  durationMs: number;
  ended: PastCheckpoint;
  goal: Goal;
  graded: Awaited<ReturnType<typeof answerMock>>;
  timeLimitMs: number;
}) {
  const moments = answerMoments(ended, graded.length);

  const causes = await inferCauses({
    answers: graded.map(({ grade, item }) => ({
      durationMs,
      missed: grade.answered && !grade.isCorrect,
      recorded: grade.recorded,
      skillId: item.skillId,
      snapshot: grade.snapshot,
      timeLimitMs,
    })),
    userId: goal.userId,
  });

  await prisma.attempt.createMany({
    data: graded.map(({ grade, item }, index) => {
      const answeredAt = moments[index] ?? ended.completedAt;

      return {
        answer: grade.recorded,
        answeredAt,
        cause: causes[index] ?? null,
        durationMs,
        evidence: grade.answered ? ("independent" as const) : null,
        fromLesson: false,
        isCorrect: grade.isCorrect,
        itemId: item.id,
        mockExamId: checkpoint.mockExamId,
        skillId: item.skillId,
        studySessionId: checkpoint.sessionId,
        userId: goal.userId,
        ...localFields(answeredAt, goal.timezone ?? "UTC"),
      };
    }),
  });
}

async function fillMock({
  checkpoint,
  goal,
  past,
}: {
  checkpoint: PastCheckpoint;
  goal: Goal;
  past: SeededPast;
}): Promise<void> {
  const blueprint = goal.examBlueprintId
    ? await loadLearnerBlueprint({
        examBlueprintId: goal.examBlueprintId,
        language: goal.language,
        wording: "store",
      })
    : null;

  const [plan, settings, block, setup] = await Promise.all([
    loadGoalPlan(goal.id),
    prisma.plan.findUnique({ select: { settings: true }, where: { goalId: goal.id } }),
    prisma.studySessionBlock.findUniqueOrThrow({ where: { id: checkpoint.blockId } }),
    loadAnytimeMockSetup({ goal, wording: "store" }),
  ]);

  const option =
    setup.options.find((candidate) => candidate.kind === "objective") ??
    setup.options.find((candidate) => candidate.kind === "full");

  if (!blueprint || !option) {
    return;
  }

  const picks = readExamPicks(settings?.settings);
  const structure = readMockStructure({ blueprint, picks });
  const skillIds = plan.skills.map((skill) => skill.id);

  const { candidates, plan: planned } = await planFromBank({
    goal,
    option,
    setup,
    userId: goal.userId,
  });

  const identity = { day: planned.day, fullLength: planned.fullLength };
  const currentPayload = readBlockPayload(block);

  const payload = toBlockPayload({
    ...currentPayload,
    checkpoint: currentPayload.checkpoint && {
      ...currentPayload.checkpoint,
      mockIdentity: identity,
    },
    itemIds: getPlannedItemIds(planned),
    skillIds,
  });

  const conditions = toPlannedConditions({
    bank: { candidates, outline: planned },
    blueprint,
    goal,
    plan: planned,
    structure,
    unpicked: readUnpickedChoices({ blueprint, picks }),
  });

  const asked = getAskedItemIds(conditions);

  const [items, areas] = await Promise.all([
    loadMockItems(asked.map((entry) => entry.itemId)),
    loadSkillAreas(goal.id),
  ]);

  const questions = asked.flatMap((entry) => {
    const item = items.get(entry.itemId);
    return item ? [{ ...entry, item }] : [];
  });

  const correct = scaleCorrect({ asked: questions.length, checkpoint });
  const minutes = Math.round(planned.minutes * MOCK_TIME_USED);
  const durationMs = Math.round((minutes * MS_PER_MINUTE) / Math.max(questions.length, 1));

  const graded = await answerMock({
    areas,
    checkpoint,
    conditions,
    correct,
    durationMs,
    questions,
    skillIds,
  });

  const result = analyzeMock({
    answers: graded.map((entry) => entry.result),
    conditions,
    minutesUsed: minutes,
    preparation: null,
    previous: null,
  });

  const ended = await past.settle(checkpoint, {
    correct: result.correct,
    minutes: planned.minutes,
    seconds: minutes * SECONDS_PER_MINUTE,
    total: questions.length,
  });

  await prisma.mockExam.create({
    data: {
      blockId: checkpoint.blockId,
      conditions,
      examBlueprintId: blueprint.id,
      finishedAt: ended.completedAt,
      goalId: goal.id,
      id: checkpoint.mockExamId,
      result,
      sectionIndex: conditions.sections.length,
      sectionStartedAt: checkpoint.startedAt,
      startedAt: checkpoint.startedAt,
      status: "finished",
      userId: goal.userId,
    },
  });

  await Promise.all([
    prisma.mockExamAnswer.createMany({
      data: graded.map(({ answer, item }) => ({
        answer: answer ?? undefined,
        durationMs,
        itemId: item.id,
        mockExamId: checkpoint.mockExamId,
      })),
    }),
    writeMockAttempts({
      checkpoint,
      durationMs,
      ended,
      goal,
      graded,
      timeLimitMs: (planned.minutes * MS_PER_MINUTE) / Math.max(questions.length, 1),
    }),
    prisma.studySessionBlock.update({
      data: {
        payload: toBlockPayload({
          ...payload,
          checkpoint: payload.checkpoint && {
            ...payload.checkpoint,
            passMark: getPassMark(questions.length),
            timeLimitMinutes: planned.minutes,
          },
          itemIds: asked.map((entry) => entry.itemId),
        }),
      },
      where: { id: checkpoint.blockId },
    }),
  ]);
}

/** Seed tooling only; grades recorded history without model calls. */
export async function buildSeededPast({ goalId, past }: { goalId: string; past: SeededPast }) {
  const goal = await prisma.goal.findUniqueOrThrow({ where: { id: goalId } });

  // Later checkpoints must see earlier questions as already answered.
  await past.checkpoints.reduce(
    (previous, checkpoint) =>
      previous.then(() =>
        checkpoint.kind === "mock"
          ? fillMock({ checkpoint, goal, past })
          : fillBoss({ checkpoint, goal, past }),
      ),
    Promise.resolve(),
  );
}
