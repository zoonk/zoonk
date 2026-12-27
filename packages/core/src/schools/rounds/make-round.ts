import "server-only";
import { askSchoolNow, changeSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { listGradeItems } from "../library/shared-items";
import { listCandidates } from "../tests/list-candidates";
import { pickSwap, spreadLevels } from "../tests/pick-test";
import { addRoundTests, changeRoundTest } from "./draft-round";
import { takeBackRound } from "./give-round";
import { listRoundCopies } from "./list-copies";
import { ROUND_QUESTIONS } from "./round-rules";
import { seeRound, seeRoundTest } from "./see-round";
import { spreadOver } from "./spread-over";

/**
 * The questions a grade's test starts with, by a rule anyone can follow: one on each thing its curriculum asks, from
 * the first to the last of the year, and more on each when there's room.
 */
async function pickForGrade({
  age,
  curriculum,
  gradeKey,
  subjectKey,
}: {
  age: number | null;
  curriculum: string | null;
  gradeKey: string;
  subjectKey: string;
}): Promise<string[]> {
  if (age === null || curriculum === null) {
    return [];
  }

  const items = await listGradeItems({ curriculum, gradeKey, subjectKey });
  const skillIds = [...new Set(items.flatMap((item) => item.skillIds))];
  const candidates = skillIds.length > 0 ? await listCandidates({ age, skillIds }) : [];
  const bySkill = Map.groupBy(candidates, ({ skillId }) => skillId);

  return spreadOver({
    groups: items.map((item) =>
      spreadLevels(item.skillIds.flatMap((id) => bySkill.get(id) ?? [])).map(({ id }) => id),
    ),
    most: ROUND_QUESTIONS,
  });
}

/** Adds a test for each of these grades in one subject, with its questions picked. */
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

  const grades = answer.data?.grades.filter(({ key }) => gradeKeys.includes(key)) ?? [];

  const picked = await Promise.all(
    grades.map(async ({ age, key: gradeKey, subjects }) => {
      const { curriculum = null } = subjects.find(({ key }) => key === subjectKey) ?? {};
      const itemIds = await pickForGrade({ age, curriculum, gradeKey, subjectKey });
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

  const { itemId: id, skillId } = question;
  const candidates = await listCandidates({ age, skillIds: [skillId] });
  const from = candidates.find((item) => item.id === id) ?? { difficulty: 0, id: "", skillId };
  const used = new Set(questions.flatMap(({ itemId }) => itemId ?? []));
  const itemId = pickSwap({ candidates, from, used });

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
