import "server-only";
import { askSchoolNow } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { findItems } from "../curricula/find-items";
import { getTopicTitle } from "../curricula/topic-title";
import { getSharedIndexes } from "../library/search-library";
import {
  type FoundTopic,
  MOST_TOPICS,
  type QuestionBank,
  countTopics,
  listAskableSkills,
  readQuestionBank,
} from "../tests/question-bank";
import { type SeenRoundTest, seeRoundTest } from "./see-round";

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

  const { age, questions, schoolId } = answer.data;

  const skillIds = itemId
    ? (await listAskableSkills({ age, itemId })).skillIds
    : [...new Set(questions.flatMap(({ skillId }) => skillId ?? []))];

  return {
    data: await readQuestionBank({
      ...asked,
      about: { schoolId },
      age,
      ask: askSchoolNow,
      skillIds,
      topicId: itemId,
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
    .flatMap((index) => findItems({ grade, index, limit: MOST_TOPICS, subject, typed }))
    .filter(({ grades, subjects }) => grades.includes(grade) && subjects.includes(subject));

  return {
    data: await countTopics({
      age,
      found: found.map(({ code, credit, hidesText, id, shortTitle, text }) => ({
        code,
        credit,
        id,
        title: getTopicTitle({ code, hidesText, shortTitle, text }),
      })),
    }),
    status: "ready",
  };
}
