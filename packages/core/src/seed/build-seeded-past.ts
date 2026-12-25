import { type Goal, db, eq, foundRow, matching, sameAs, sum, tables } from "@zoonk/db";
import { type PastCheckpoint, type SeededPast } from "@zoonk/db/seed";
import "server-only";
import { MS_PER_MINUTE, MS_PER_SECOND } from "@zoonk/utils/date";
import { getDateInTimeZone, getHourInTimeZone } from "@zoonk/utils/time-zone";
import { loadCheckpointCandidates } from "../checkpoints/_utils/checkpoint-candidates";
import {
  getPassMark,
  hasPassedCheckpoint,
  selectCheckpointItems,
} from "../checkpoints/checkpoint-rules";
import { loadAnytimeMockSetup } from "../exams/mocks/_utils/anytime-mock-setup";
import { writeMockSitting } from "../exams/mocks/_utils/create-anytime-mock";
import { loadSkillAreas } from "../exams/mocks/_utils/mock-candidates";
import { gradeMockItem } from "../exams/mocks/_utils/mock-item-grading";
import { type MockItem, loadMockItems } from "../exams/mocks/_utils/mock-items";
import { getAskedItemIds } from "../exams/mocks/_utils/mock-sections";
import { findPlanMock } from "../exams/mocks/_utils/owned-mock";
import { type GradedMockAnswer, analyzeMock } from "../exams/mocks/mock-analysis";
import { type MockAnswer } from "../exams/mocks/mock-answer-contract";
import { type MockConditions } from "../exams/mocks/mock-contract";
import { findMockOption } from "../exams/mocks/mock-options";
import { listMockWrittenRequests } from "../exams/mocks/written-parts";
import { getItemMarking } from "../exams/scoring/mock-points";
import { getPickOutcome } from "../exams/scoring/partial-credit";
import { loadGoalPlan } from "../learner/_utils/goal-skill-graph";
import { loadSkillHistory } from "../learner/_utils/skill-answer-history";
import { loadQuestionBank } from "../library/items/load-question-bank";
import { inferMistakeCause } from "../mistakes/mistake-cause";
import { type MistakeSnapshot } from "../mistakes/mistake-snapshot";
import { getStudyAnswerEvidence } from "../sessions/_utils/record-study-answer";
import { gradeSessionAnswer, parseSessionItem } from "../sessions/_utils/session-items";
import { readBlockPayload, toBlockPayload } from "../sessions/block-payload";
import { loadMockPaper } from "../stops/_utils/long-task-size";
import { draftOwnPrompts, sitOwnQuestions } from "./start-seeded-mock";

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
          [skillId, await loadSkillHistory({ skillId, transaction: db, userId })] as const,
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
    ? await db.query.planItems.findFirst({ where: { id: checkpoint.planItemId } })
    : null;

  if (!item) {
    return;
  }

  const taught = await db.query.planItems.findMany({
    columns: { skillId: true },
    where: {
      kind: "lesson",
      planId: item.planId,
      skillId: { isNotNull: true },
      stage: sameAs(item.stage),
    },
  });

  const skillIds = [...new Set(taught.flatMap(({ skillId }) => skillId ?? []))];

  const candidates = await loadCheckpointCandidates({
    bank: await loadQuestionBank({ goal }),
    examBlueprintId: goal.examBlueprintId,
    skillIds,
    userId: goal.userId,
  });

  const itemIds = selectCheckpointItems({ candidates, skillIds }).slice(0, checkpoint.total);
  const rows = await db.query.items.findMany({ where: { id: { in: [...itemIds] } } });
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

  const [block, progress, [future]] = await Promise.all([
    db.query.studySessionBlocks.findFirst({ where: { id: checkpoint.blockId } }).then(foundRow),
    db.query.userProgress.findFirst({ where: { userId: goal.userId } }).then(foundRow),
    db
      .select({ brainPower: sum(tables.learningEvents.brainPower).mapWith(Number) })
      .from(tables.learningEvents)
      .where(matching.learningEvents({ endedAt: { gt: ended.completedAt }, userId: goal.userId })),
  ]);

  const after = Number(progress.totalBrainPower) - (future?.brainPower ?? 0);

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

  const attempts = graded.map(({ answer, row }, index) => {
    const answeredAt = moments[index] ?? ended.completedAt;

    return {
      answer: answer.recorded,
      answeredAt,
      cause: causes[index] ?? null,
      durationMs,
      evidence: getStudyAnswerEvidence({ blank: false }),
      fromLesson: false,
      isCorrect: answer.isCorrect,
      itemId: row.id,
      skillId: row.skillId,
      studySessionId: checkpoint.sessionId,
      userId: goal.userId,
      ...localFields(answeredAt, goal.timezone ?? "UTC"),
    };
  });

  await Promise.all([
    attempts.length > 0 ? db.insert(tables.attempts).values(attempts) : null,
    db
      .update(tables.studySessionBlocks)
      .set({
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
      })
      .where(eq(tables.studySessionBlocks.id, checkpoint.blockId))
      .returning({ id: tables.studySessionBlocks.id })
      .then(foundRow),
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
  conditions,
  correct,
  durationMs,
  mockId,
  questions,
  skillIds,
}: {
  areas: ReadonlyMap<string, string>;
  conditions: MockConditions;
  correct: number;
  durationMs: number;
  mockId: string;
  questions: readonly { item: MockItem; section: number }[];
  skillIds: readonly string[];
}) {
  const skills = await db.query.skills.findMany({ where: { id: { in: [...skillIds] } } });
  const skillNames = new Map(skills.map((skill) => [skill.id, skill.name]));

  return questions.map(({ item, section }, index) => {
    const isRight = isRightAt({ correct, index, total: questions.length });
    const answer = pickAnswer({ conditions, isRight, item, mockId });
    const grade = gradeMockItem({ answer, item, mock: { conditions, id: mockId } });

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
  mockId,
  timeLimitMs,
}: {
  checkpoint: PastCheckpoint;
  durationMs: number;
  ended: PastCheckpoint;
  goal: Goal;
  graded: Awaited<ReturnType<typeof answerMock>>;
  mockId: string;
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

  if (graded.length > 0) {
    await db.insert(tables.attempts).values(
      graded.map(({ grade, item }, index) => {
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
          mockExamId: mockId,
          skillId: item.skillId,
          studySessionId: checkpoint.sessionId,
          userId: goal.userId,
          ...localFields(answeredAt, goal.timezone ?? "UTC"),
        };
      }),
    );
  }
}

/**
 * Sits the checkpoint's mock as the learner's Start did, from questions written for this copy
 * alone, so its paper is one a real start would have built: its written tasks bound to prompts.
 * What a start owes was done long ago, so it owes nothing now.
 */
async function sitPastMock({ checkpoint, goal }: { checkpoint: PastCheckpoint; goal: Goal }) {
  const [block, setup, paper] = await Promise.all([
    db.query.studySessionBlocks.findFirst({ where: { id: checkpoint.blockId } }).then(foundRow),
    loadAnytimeMockSetup({ goal, wording: "store" }),
    loadMockPaper({ goal }),
  ]);

  const { day } = readBlockPayload(block).checkpoint?.mockIdentity ?? paper.identity;

  const option = findMockOption({
    options: setup.options,
    shape: { area: null, day, kind: "full" },
  });

  if (!option) {
    throw new Error(`The seeded past mock has no paper for day ${day}.`);
  }

  const prompts = await draftOwnPrompts({
    blueprint: setup.blueprint,
    goal,
    requests: listMockWrittenRequests({ shape: option, structure: setup.structure }),
  });

  const started = await db.transaction((tx) =>
    sitOwnQuestions({
      goal,
      perArea: paper.questions,
      prompts,
      start: () =>
        writeMockSitting({
          blockId: checkpoint.blockId,
          goal,
          localDate: checkpoint.localDate,
          now: checkpoint.startedAt,
          option,
          owe: () => Promise.resolve(),
          setup,
          tx,
          userId: goal.userId,
        }),
      tx,
    }),
  );

  if (started.status !== "started") {
    throw new Error(`The seeded past mock didn't start (${started.status}).`);
  }

  const owned = await findPlanMock({ id: checkpoint.blockId, userId: goal.userId });

  if (!owned?.mock) {
    throw new Error("The seeded past mock wasn't stored.");
  }

  return { block, mock: owned.mock };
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
  const { block, mock } = await sitPastMock({ checkpoint, goal });
  const { conditions } = mock;
  const plan = await loadGoalPlan(goal.id);
  const skillIds = plan.skills.map((skill) => skill.id);
  const asked = getAskedItemIds(conditions);

  const [items, areas] = await Promise.all([
    loadMockItems(asked.map((entry) => entry.itemId)),
    loadSkillAreas(goal.id),
  ]);

  const questions = asked.flatMap((entry) => {
    const item = items.get(entry.itemId);
    return item ? [{ ...entry, item }] : [];
  });

  const timeLimit = conditions.sections.reduce((total, section) => total + section.minutes, 0);
  const correct = scaleCorrect({ asked: questions.length, checkpoint });
  const minutes = Math.round(timeLimit * MOCK_TIME_USED);
  const durationMs = Math.round((minutes * MS_PER_MINUTE) / Math.max(questions.length, 1));

  const graded = await answerMock({
    areas,
    conditions,
    correct,
    durationMs,
    mockId: mock.id,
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
    minutes: timeLimit,
    seconds: minutes * SECONDS_PER_MINUTE,
    total: questions.length,
  });

  const payload = readBlockPayload(block);

  const answers = graded.map(({ answer, item }) => ({
    answer: answer ?? undefined,
    durationMs,
    itemId: item.id,
    mockExamId: mock.id,
  }));

  await Promise.all([
    db
      .update(tables.mockExams)
      .set({
        finishedAt: ended.completedAt,
        result,
        sectionIndex: conditions.sections.length,
        status: "finished",
      })
      .where(eq(tables.mockExams.id, mock.id))
      .returning({ id: tables.mockExams.id })
      .then(foundRow),
    answers.length > 0 ? db.insert(tables.mockExamAnswers).values(answers) : null,
    writeMockAttempts({
      checkpoint,
      durationMs,
      ended,
      goal,
      graded,
      mockId: mock.id,
      timeLimitMs: (timeLimit * MS_PER_MINUTE) / Math.max(questions.length, 1),
    }),
    db
      .update(tables.studySessionBlocks)
      .set({
        payload: toBlockPayload({
          ...payload,
          checkpoint: payload.checkpoint && {
            ...payload.checkpoint,
            mockIdentity: { day: conditions.day, fullLength: conditions.fullLength },
            passMark: getPassMark(questions.length),
            timeLimitMinutes: timeLimit,
          },
          itemIds: asked.map((entry) => entry.itemId),
          skillIds,
        }),
      })
      .where(eq(tables.studySessionBlocks.id, checkpoint.blockId))
      .returning({ id: tables.studySessionBlocks.id })
      .then(foundRow),
  ]);
}

/** Seed tooling only; grades recorded history without model calls. */
export async function buildSeededPast({ goalId, past }: { goalId: string; past: SeededPast }) {
  const goal = foundRow(await db.query.goals.findFirst({ where: { id: goalId } }));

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
