import "server-only";
import { type z } from "zod";
import { getLessonSkillRows, getSkillsBefore, toIdKey } from "../../library/_utils/shared-rows";
import { askSchoolNow, changeSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { listItemSkills } from "../library/item-lessons";
import { listTopicsNow } from "../room/topics-now";
import { getCourseUnits } from "../student/get-my-day";
import { getYoungest } from "../work/old-enough";
import { seeToGive } from "../work/see-to-give";
import { listSkillsNow } from "../work/skills-now";
import { changeTest, draftTest } from "./draft-test";
import { listCandidates } from "./list-candidates";
import { draftExam } from "./official-exams";
import { MAKING_ONE } from "./only-draft";
import { seeTestToCopy } from "./own-tests";
import { pickAnother, pickFirstTest, pickTest } from "./pick-test";
import { type QuestionBank, listAskableSkills, readQuestionBank } from "./question-bank";
import { seeTest } from "./see-test";
import { type SeenTest } from "./test-schema";

/** A test is on what was taught lately, and what a class did weeks ago is another's. */
const RECENT_LESSONS = 12;
const NEXT_LESSONS = 4;
/** To pick a question from, one skill at a time. */
const MOST_SKILLS = 8;

type Room = NonNullable<z.output<typeof seeToGive.output>>;

async function listCourseLessons({ courses }: Room): Promise<string[]> {
  const units = await Promise.all(
    toIdKey(courses.map(({ courseId }) => courseId)).map((id) => getCourseUnits(id)),
  );

  return units.flatMap((course) =>
    course.units.flatMap(({ lessons }) => lessons.map(({ id }) => id)),
  );
}

/** Every skill of some lessons, in the lessons' own order. */
async function listSkillsOf(lessonIds: readonly string[]): Promise<string[]> {
  const rows = await getLessonSkillRows(toIdKey(lessonIds));

  const inOrder = lessonIds.flatMap((id) =>
    rows.filter(({ lessonId }) => lessonId === id).map(({ skillId }) => skillId),
  );

  return [...new Set(inOrder)];
}

/** What was taught since the last test, or lately, in lessons or in class, or what comes first when nothing was yet. */
async function listTaughtSkills(room: Room): Promise<string[]> {
  const { lessonIds, newLessonIds } = room;
  const taught = newLessonIds.length > 0 ? newLessonIds : lessonIds;

  if (taught.length > 0) {
    return listSkillsOf(taught.slice(-RECENT_LESSONS));
  }

  if (room.lastItemIds.length > 0) {
    const topics = await Promise.all(room.lastItemIds.map((id) => listItemSkills(id)));
    return [...new Set(topics.flat())];
  }

  const course = await listCourseLessons(room);
  return listSkillsOf(course.slice(0, NEXT_LESSONS));
}

/** Those of these skills with a question this class can be asked. */
async function listSkillsInTests({
  room,
  skillIds,
}: {
  room: Room;
  skillIds: readonly string[];
}): Promise<string[]> {
  const age = getYoungest(room);
  const candidates = age === null ? [] : await listCandidates({ age, skillIds });
  const askable = new Set(candidates.map(({ skillId }) => skillId));
  return skillIds.filter((id) => askable.has(id));
}

/** What this year's course leans on and doesn't teach, or where it starts when it leans on nothing. */
async function listFirstSkills(room: Room): Promise<string[]> {
  const own = await listSkillsOf(await listCourseLessons(room));
  const before = await getSkillsBefore(toIdKey(own));

  const inOrder = own.flatMap((id) =>
    before.filter(({ skillId }) => skillId === id).map(({ prerequisiteId }) => prerequisiteId),
  );

  const askable = await listSkillsInTests({ room, skillIds: [...new Set(inOrder)] });
  return askable.length > 0 ? askable : own;
}

/** The questions a test starts with, by rules: what was taught, or what the class brings from before. */
async function pickItems({ isFirst, room }: { isFirst: boolean; room: Room }): Promise<string[]> {
  const age = getYoungest(room);

  // Without our questions its teacher writes them all.
  if (age === null || !room.hasLessons) {
    return [];
  }

  const skillIds = await (isFirst ? listFirstSkills : listTaughtSkills)(room);
  const candidates = await listCandidates({ age, skillIds });

  return isFirst
    ? pickFirstTest({ candidates, skillIds })
    : pickTest({ askedItemIds: new Set(room.askedItemIds), candidates, skillIds });
}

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

  const itemIds = startsEmpty ? [] : await pickItems({ isFirst, room });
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
