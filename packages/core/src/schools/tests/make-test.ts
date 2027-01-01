import "server-only";
import { type z } from "zod";
import { askSchoolNow, changeSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { listTopicsNow } from "../room/topics-now";
import { seeToGive } from "../work/see-to-give";
import { listSkillsNow } from "../work/skills-now";
import { changeTest, draftTest } from "./draft-test";
import { listCandidates } from "./list-candidates";
import { draftExam } from "./official-exams";
import { MAKING_ONE } from "./only-draft";
import { seeTestToCopy } from "./own-tests";
import { pickAnother } from "./pick-test";
import { type QuestionBank, listAskableSkills, readQuestionBank } from "./question-bank";
import { seeTest } from "./see-test";
import { type SeenTest } from "./test-schema";
import { RECENT_LESSONS, findTestStart } from "./test-start";

/** To pick a question from, one skill at a time. */
const MOST_SKILLS = 8;

/** A test drafted by rules, ready for its teacher to change. With no question in the bank it starts empty. */
export async function makeTestDraft({
  classSubjectId,
  examKey,
  isFirst,
  startsEmpty = false,
  title,
}: {
  classSubjectId: string;
  /** An official exam the class sits, which decides its questions and its clock. */
  examKey?: string;
  isFirst: boolean;
  /** Its teacher has questions of their own. */
  startsEmpty?: boolean;
  title: string;
}): Promise<SchoolAnswer<z.output<typeof draftTest.output>>> {
  const answer = await askSchoolNow(seeToGive, { classSubjectId });

  if (answer.status !== "ready") {
    return answer;
  }

  const { data: room } = answer;

  if (!room) {
    return { reason: "yearClosed", status: "refused" };
  }

  if (examKey !== undefined) {
    const exam = await draftExam({ examKey, room });

    if (!exam) {
      return { reason: "noQuestions", status: "refused" };
    }

    const { askOf, examBlueprintId, framework, gradeKey, itemIds, minutes, name } = exam;
    const { realQuestions: questions } = exam;

    return changeSchool(draftTest, {
      asks: itemIds.map((itemId) => ({ itemId })),
      classSubjectId,
      exam: { askOf, examBlueprintId, framework, gradeKey, name, questions },
      isFirst: false,
      setup: { minutes },
      title,
    });
  }

  const { itemIds } = startsEmpty ? { itemIds: [] } : await findTestStart({ isFirst, room });
  const asks = itemIds.map((itemId) => ({ itemId }));
  return changeSchool(draftTest, { asks, classSubjectId, isFirst, title });
}

/**
 * A test somebody gave before, as a new draft for one of their classes, in any of their schools. Both ends are
 * checked as whoever is asking: that they gave that test, and that they may make one here.
 */
export async function copyOwnTest({
  assignmentId,
  classSubjectId,
}: {
  assignmentId: string;
  classSubjectId: string;
}): Promise<SchoolAnswer<z.output<typeof draftTest.output>>> {
  const [answer, room] = [
    await askSchoolNow(seeTestToCopy, { assignmentId }),
    await askSchoolNow(seeToGive, { classSubjectId }),
  ];

  if (answer.status !== "ready") {
    return answer;
  }

  if (room.status !== "ready") {
    return room;
  }

  const { test } = answer.data;

  if (!test) {
    return { status: "notFound" };
  }

  if (!room.data) {
    return { reason: "yearClosed", status: "refused" };
  }

  const isSameSchool = test.schoolId === room.data.schoolId;
  const asks = test.asks.filter(({ isTheirs }) => isTheirs || isSameSchool);
  const { exam, setup, title } = test;

  return changeSchool(draftTest, {
    asks: asks.map(({ ask }) => ask),
    classSubjectId,
    ...(exam && {
      exam: {
        ...exam,
        askOf: Object.fromEntries(
          asks.flatMap(({ ask, askId }) => (askId && "itemId" in ask ? [[ask.itemId, askId]] : [])),
        ),
      },
    }),
    isFirst: false,
    setup,
    title,
  });
}

const NOTHING_ELSE = { reason: "nothingElse", status: "refused" } as const;

/** Another question of the same skill and level, in the place of this one. */
export async function swapTestQuestion({
  assignmentId,
  questionId,
}: {
  assignmentId: string;
  questionId: string;
}): Promise<SchoolAnswer<unknown>> {
  const answer = await askSchoolNow(seeTest, { assignmentId });

  if (answer.status !== "ready") {
    return answer;
  }

  const question = answer.data?.questions.find(({ id }) => id === questionId);
  const { exam = null, questions = [], youngest: age = null } = answer.data ?? {};

  if (!question?.skillId || age === null) {
    return NOTHING_ELSE;
  }

  const { itemId: from, skillId } = question;

  const found = await listCandidates({
    age,
    examBlueprintId: exam?.examBlueprintId,
    skillIds: [skillId],
  });

  // An exam's questions keep the exam's number of choices.
  const candidates = exam
    ? found.filter(({ options }) => (options ?? 0) === question.choices.length)
    : found;

  const itemId = pickAnother({ asked: { itemId: from, skillId }, candidates, questions });

  return itemId
    ? changeSchool(changeTest, { assignmentId, change: { itemId, kind: "swap", questionId } })
    : NOTHING_ELSE;
}

type Drafted = Pick<SeenTest, "askedItemIds" | "classSubjectId" | "questions" | "youngest">;

/**
 * The skills of what's in the test already, then what this class can be asked now, as giving it work offers, and the
 * topic it's at, for a class nobody has written anything for.
 */
async function listBankSkills({
  classSubjectId,
  questions,
  youngest: age,
}: Drafted): Promise<{ skillIds: string[]; topicId: string | null }> {
  const answer = await askSchoolNow(seeToGive, { classSubjectId });
  const room = answer.status === "ready" ? answer.data : null;

  const topics = room ? await listTopicsNow(room) : [];

  const now =
    room && age !== null
      ? await listSkillsNow({
          age,
          lessonIds: room.lessonIds.slice(-RECENT_LESSONS).toReversed(),
          most: MOST_SKILLS,
          topics,
        })
      : [];

  return {
    skillIds: [
      ...new Set([
        ...questions.flatMap(({ skillId }) => skillId ?? []),
        ...now.map(({ id }) => id),
      ]),
    ],
    topicId: topics[0]?.id ?? null,
  };
}

/**
 * What a teacher can add to a test from the bank, one skill at a time: those of the test, then the class's latest,
 * or the ones behind an official code they looked for.
 */
export async function readTestBank({
  assignmentId,
  itemId,
  most,
  skillId,
}: {
  assignmentId: string;
  itemId?: string;
  most?: number;
  skillId?: string;
}): Promise<SchoolAnswer<QuestionBank>> {
  const answer = await askSchoolNow(seeTest, { assignmentId });

  if (answer.status !== "ready") {
    return answer;
  }

  const { data: test } = answer;

  if (!test || test.isGiven) {
    return { reason: "given", status: "refused" };
  }

  const { askedItemIds: asked, exam, questions, youngest: age } = test;

  const { skillIds, topicId } = itemId
    ? { skillIds: (await listAskableSkills({ age, itemId })).skillIds, topicId: itemId }
    : await listBankSkills(test);

  return {
    data: await readQuestionBank({
      about: { classSubjectId: test.classSubjectId },
      age,
      ask: askSchoolNow,
      asked,
      examBlueprintId: exam?.examBlueprintId,
      most,
      skillId,
      skillIds,
      topicId,
      used: questions.flatMap((question) => question.itemId ?? []),
    }),
    status: "ready",
  };
}

/** One of the bank's questions into the test they're making for a class, or into a new one it starts. */
export async function addToClassTest({
  classSubjectId,
  itemId,
  title,
}: {
  classSubjectId: string;
  itemId: string;
  /** What a new one is called. */
  title: string;
}): Promise<SchoolAnswer<unknown>> {
  const room = await askSchoolNow(seeToGive, { classSubjectId });

  if (room.status !== "ready") {
    return room;
  }

  if (!room.data) {
    return { reason: "yearClosed", status: "refused" };
  }

  const draft = room.data.testDrafts.find(({ isFirst }) => !isFirst);

  if (draft) {
    return changeSchool(changeTest, { assignmentId: draft.id, change: { itemId, kind: "add" } });
  }

  const started = await changeSchool(draftTest, {
    asks: [{ itemId }],
    classSubjectId,
    isFirst: false,
    isOnlyOne: true,
    title,
  });

  // Two questions pressed one after another go into the same test.
  return started.status === "refused" && started.reason === MAKING_ONE
    ? addToClassTest({ classSubjectId, itemId, title })
    : started;
}
