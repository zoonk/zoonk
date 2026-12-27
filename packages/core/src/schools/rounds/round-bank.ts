import "server-only";
import { toIdKey } from "../../library/_utils/shared-rows";
import { askSchoolNow } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { findItems } from "../curricula/find-items";
import { keepAskable } from "../library/count-questions";
import { listSkillsBehind } from "../library/exam-lists";
import { getSharedIndexes } from "../library/search-library";
import {
  type FoundTopic,
  type QuestionBank,
  listAskableSkills,
  readQuestionBank,
} from "../tests/question-bank";
import { type SeenRoundTest, seeRoundTest } from "./see-round";

/** Many topics have no question yet, so a search looks further than it shows. */
const MOST_LOOKED_AT = 48;
const MOST_TOPICS = 8;

/** Still being made: once it's given, what it asks never changes. */
async function readOpenTest(roundTestId: string): Promise<SchoolAnswer<SeenRoundTest>> {
  const answer = await askSchoolNow(seeRoundTest, { roundTestId });

  if (answer.status !== "ready") {
    return answer;
  }

  return answer.data && !answer.data.isGiven
    ? { data: answer.data, status: "ready" }
    : { reason: "given", status: "refused" };
}

/** What an office can add to a grade's test: more on what it asks, or on an official code. */
export async function readRoundBank({
  itemId,
  roundTestId,
  ...asked
}: {
  itemId?: string;
  most?: number;
  roundTestId: string;
  skillId?: string;
}): Promise<SchoolAnswer<QuestionBank>> {
  const answer = await readOpenTest(roundTestId);

  if (answer.status !== "ready") {
    return answer;
  }

  const { age, questions } = answer.data;

  const skillIds = itemId
    ? (await listAskableSkills({ age, itemId })).skillIds
    : [...new Set(questions.flatMap(({ skillId }) => skillId ?? []))];

  return {
    data: await readQuestionBank({
      ...asked,
      age,
      skillIds,
      used: questions.flatMap((question) => question.itemId ?? []),
    }),
    status: "ready",
  };
}

/** What somebody typed, among what the grade's own curriculum asks of it in this subject. */
export async function findTopicsForRound({
  roundTestId,
  typed,
}: {
  roundTestId: string;
  typed: string;
}): Promise<SchoolAnswer<FoundTopic[]>> {
  const answer = await readOpenTest(roundTestId);

  if (answer.status !== "ready") {
    return answer;
  }

  const { age, curriculum, gradeKey: grade, subjectKey: subject } = answer.data;
  const indexes = await getSharedIndexes(curriculum ? [curriculum] : []);

  const found = indexes
    .flatMap((index) => findItems({ grade, index, limit: MOST_LOOKED_AT, subject, typed }))
    .filter(({ grades, subjects }) => grades.includes(grade) && subjects.includes(subject));

  const behind = await listSkillsBehind(toIdKey(found.map(({ id }) => id)));

  const askable = await keepAskable({
    ageOf: () => age,
    items: found.map(({ code, credit, hidesText, id, shortTitle, text }) => ({
      code,
      credit,
      id,
      skillIds: behind.find(({ itemId }) => itemId === id)?.skillIds ?? [],
      title: shortTitle ?? (hidesText ? (code ?? "") : text),
    })),
  });

  return {
    data: askable.slice(0, MOST_TOPICS).map(({ skillIds: _skills, ...topic }) => topic),
    status: "ready",
  };
}
