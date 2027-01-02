import "server-only";
import { askSchool, askSchoolNow, changeSchool } from "../access/run-school-capability";
import { type SchoolAnswer, withData } from "../access/school-answer";
import { QUESTIONS_A_PRESS } from "../content/question-work";
import { type QuestionsMaking, getQuestionsMaking } from "../library/questions-making";
import { listGradeItems } from "../library/shared-items";
import { listCandidates } from "../tests/list-candidates";
import { HEARD_TEST_SKILLS, pickAnother, spread, spreadLevels } from "../tests/pick-test";
import { type TestStart } from "../tests/test-start";
import { isHeardAt } from "../work/old-enough";
import { addRoundTests, changeRoundTest } from "./draft-round";
import { takeBackRound } from "./give-round";
import { listRoundCopies } from "./list-copies";
import { ROUND_QUESTIONS } from "./round-rules";
import { seeRound, seeRoundTest } from "./see-round";
import { spreadOver } from "./spread-over";

/** A few questions on each of these are a whole test. */
const ROUND_TOPICS = 7;

/**
 * What a grade's test starts with, by a rule anyone can follow: one question on each thing its curriculum asks, from
 * the first to the last of the year, and more on each when there's room.
 */
async function startForGrade({
  age,
  curriculum,
  gradeKey,
  subjectKey,
}: {
  age: number | null;
  curriculum: string | null;
  gradeKey: string;
  subjectKey: string;
}): Promise<TestStart> {
  if (age === null || curriculum === null) {
    return { itemIds: [], missingIds: [] };
  }

  const items = await listGradeItems({ curriculum, gradeKey, subjectKey });
  const skillIds = [...new Set(items.flatMap((item) => item.skillIds))];
  const candidates = skillIds.length > 0 ? await listCandidates({ age, skillIds }) : [];
  const bySkill = Map.groupBy(candidates, ({ skillId }) => skillId);

  const itemIds = spreadOver({
    groups: items.map((item) =>
      spreadLevels(item.skillIds.flatMap((id) => bySkill.get(id) ?? [])).map(({ id }) => id),
    ),
    most: ROUND_QUESTIONS,
  });

  const most = isHeardAt(age) ? HEARD_TEST_SKILLS : ROUND_TOPICS;
  // What a class writes isn't a question to pick an answer of.
  const topics = spread(
    items.filter(({ isWriting }) => !isWriting),
    most,
  );

  const isThin = itemIds.length * 2 < most * QUESTIONS_A_PRESS;

  return {
    itemIds,
    missingIds: isThin
      ? topics.filter((topic) => !topic.skillIds.some((id) => bySkill.has(id))).map(({ id }) => id)
      : [],
  };
}

/** What a grade's test with no questions could have: some to make, or how many are there to start with. */
export type RoundTestStart = { count: number; making: QuestionsMaking | null };

/** Asked where an office opens one that's empty. */
export async function getRoundTestStart(
  roundTestId: string,
): Promise<SchoolAnswer<RoundTestStart | null>> {
  "use cache: private";

  return withData(await askSchool(seeRoundTest, { roundTestId }), async (test) => {
    const { age, hasLessons } = test;
    const start = hasLessons ? await startForGrade(test) : { itemIds: [], missingIds: [] };

    const making = await getQuestionsMaking({
      about: { roundTestId },
      age,
      ask: askSchool,
      ids: start.missingIds,
    });

    return { data: { count: start.itemIds.length, making }, status: "ready" };
  });
}

/**
 * Adds a test for each of these grades in one subject, with its questions picked where they can be ours. One that's
 * there and still has none gets them.
 */
export async function addTestsToRound({
  gradeKeys,
  roundId,
  subjectKey,
}: {
  gradeKeys: readonly string[];
  roundId: string;
  subjectKey: string;
}): Promise<SchoolAnswer<unknown>> {
  const answer = await askSchoolNow(seeRound, { roundId });

  if (answer.status !== "ready") {
    return answer;
  }

  const hasBank = answer.data?.hasLessons ?? false;
  const grades = answer.data?.grades.filter(({ key }) => gradeKeys.includes(key)) ?? [];

  const picked = await Promise.all(
    grades.map(async ({ age, key: gradeKey, subjects }) => {
      const { curriculum = null } = subjects.find(({ key }) => key === subjectKey) ?? {};

      const { itemIds } = hasBank
        ? await startForGrade({ age, curriculum, gradeKey, subjectKey })
        : { itemIds: [] };

      return { asks: itemIds.map((itemId) => ({ itemId })), gradeKey };
    }),
  );

  return changeSchool(addRoundTests, { grades: picked, roundId, subjectKey });
}

const NOTHING_ELSE = { reason: "nothingElse", status: "refused" } as const;

/** Another question of the same skill and level, in the place of this one. */
export async function swapRoundQuestion({
  questionId,
  roundTestId,
}: {
  questionId: string;
  roundTestId: string;
}): Promise<SchoolAnswer<unknown>> {
  const answer = await askSchoolNow(seeRoundTest, { roundTestId });

  if (answer.status !== "ready") {
    return answer;
  }

  const { age = null, questions = [] } = answer.data ?? {};
  const question = questions.find(({ id }) => id === questionId);

  if (!question?.skillId || age === null) {
    return NOTHING_ELSE;
  }

  const { itemId: from, skillId } = question;
  const candidates = await listCandidates({ age, skillIds: [skillId] });
  const itemId = pickAnother({ asked: { itemId: from, skillId }, candidates, questions });

  return itemId
    ? changeSchool(changeRoundTest, { change: { itemId, kind: "swap", questionId }, roundTestId })
    : NOTHING_ELSE;
}

/** Takes a round back while no class has it. An office can't look inside its schools and write at once, so it asks first. */
export async function takeBackIfFree(roundId: string): Promise<SchoolAnswer<unknown>> {
  const answer = await askSchoolNow(listRoundCopies, { roundId });

  if (answer.status !== "ready") {
    return answer;
  }

  return answer.data.copies.some(({ isGiven }) => isGiven)
    ? { reason: "started", status: "refused" }
    : changeSchool(takeBackRound, { roundId });
}
