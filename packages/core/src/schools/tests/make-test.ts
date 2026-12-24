import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import {
  getLessonSkillRows,
  getSkillNameRows,
  getSkillsBefore,
  toIdKey,
} from "../../library/_utils/shared-rows";
import { type PracticeCandidate, readTestCandidates } from "../../library/items/practice-bank";
import { askSchoolNow, changeSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { defineSchoolTask } from "../phone/define-school-task";
import { getCourseUnits } from "../student/get-my-day";
import { listQuestionTexts } from "../work/given-rows";
import { STAGES, getYoungest, isOldEnough } from "../work/old-enough";
import { copyBankQuestions } from "../work/practice-questions";
import { pickStage } from "../work/practice-to-give";
import { seeToGive } from "../work/see-to-give";
import { toJson } from "../work/to-json";
import { changeTest, draftTest } from "./draft-test";
import { pickFirstTest, pickSwap, pickTest } from "./pick-test";
import { type SeenTest, seeTest } from "./see-test";

/** A test is on what was taught lately, and what a class did weeks ago is another's. */
const RECENT_LESSONS = 12;
const NEXT_LESSONS = 4;
const MOST_TO_PICK = 12;

type Room = NonNullable<z.output<typeof seeToGive.output>>;

/** The questions of each skill this class can be asked: its own age's, or an easier age's when there's none. */
async function listCandidates({
  age,
  skillIds,
}: {
  age: number;
  skillIds: readonly string[];
}): Promise<PracticeCandidate[]> {
  const candidates = await readTestCandidates({
    skillIds,
    stages: STAGES.filter((stage) => isOldEnough({ age, stage })),
  });

  return skillIds.flatMap((skillId) =>
    pickStage({ age, candidates: candidates.filter((item) => item.skillId === skillId), skillId }),
  );
}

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

/** What was taught since the last test, or lately, or what comes first when nothing was yet. */
async function listTaughtSkills(room: Room): Promise<string[]> {
  const { lessonIds, newLessonIds } = room;
  const taught = newLessonIds.length > 0 ? newLessonIds : lessonIds;

  if (taught.length > 0) {
    return listSkillsOf(taught.slice(-RECENT_LESSONS));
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

/** A test drafted by rules, ready for its teacher to change. With no question in the bank it starts empty. */
export async function makeTestDraft({
  classSubjectId,
  isFirst,
  title,
}: {
  classSubjectId: string;
  isFirst: boolean;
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

  const age = getYoungest(room);
  const skillIds = age === null ? [] : await (isFirst ? listFirstSkills : listTaughtSkills)(room);
  const candidates = age === null ? [] : await listCandidates({ age, skillIds });

  const itemIds = isFirst
    ? pickFirstTest({ candidates, skillIds })
    : pickTest({ askedItemIds: new Set(room.askedItemIds), candidates, skillIds });

  return changeSchool(draftTest, { classSubjectId, isFirst, itemIds, title });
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
  const { questions = [], youngest: age = null } = answer.data ?? {};

  if (!question?.skillId || age === null) {
    return NOTHING_ELSE;
  }

  const { itemId: id, skillId } = question;
  const candidates = await listCandidates({ age, skillIds: [skillId] });
  const from = candidates.find((item) => item.id === id) ?? { difficulty: 0, id: "", skillId };
  const used = new Set(questions.flatMap(({ itemId }) => itemId ?? []));
  const itemId = pickSwap({ candidates, from, used });

  return itemId
    ? changeSchool(changeTest, { assignmentId, change: { itemId, kind: "swap", questionId } })
    : NOTHING_ELSE;
}

const testBankSchema = z.object({
  /** The bank's, on the skill that was picked, with those the class wasn't asked first. */
  questions: z.array(
    z.object({ choices: z.array(z.string()), itemId: z.string(), text: z.string() }),
  ),
  skillId: z.string().nullable(),
  /** Those of the test, then the class's latest. */
  skills: z.array(z.object({ id: z.string(), name: z.string() })),
});
export type TestBank = z.output<typeof testBankSchema>;

type Drafted = Pick<SeenTest, "askedItemIds" | "classSubjectId" | "questions" | "youngest">;

async function listBankSkills({ classSubjectId, questions }: Drafted): Promise<string[]> {
  const room = await askSchoolNow(seeToGive, { classSubjectId });
  const lately = room.status === "ready" && room.data ? await listTaughtSkills(room.data) : [];
  return [...new Set([...questions.flatMap(({ skillId }) => skillId ?? []), ...lately])];
}

/** What a teacher can add to a test from the bank, one skill at a time. */
export async function readTestBank({
  assignmentId,
  skillId: picked,
}: {
  assignmentId: string;
  skillId?: string;
}): Promise<SchoolAnswer<TestBank>> {
  const answer = await askSchoolNow(seeTest, { assignmentId });

  if (answer.status !== "ready") {
    return answer;
  }

  const { data: test } = answer;

  if (!test || test.isGiven) {
    return { reason: "given", status: "refused" };
  }

  const skillIds = await listBankSkills(test);
  const skillId = skillIds.find((id) => id === picked) ?? skillIds[0] ?? null;
  const used = new Set(test.questions.flatMap(({ itemId }) => itemId ?? []));
  const asked = new Set(test.askedItemIds);

  const [names, candidates] = await Promise.all([
    getSkillNameRows(toIdKey(skillIds)),
    test.youngest === null || skillId === null
      ? []
      : listCandidates({ age: test.youngest, skillIds: [skillId] }),
  ]);

  const free = candidates.filter(({ id }) => !used.has(id));

  const inOrder = [
    ...free.filter(({ id }) => !asked.has(id)),
    ...free.filter(({ id }) => asked.has(id)),
  ];

  const copied = await copyBankQuestions(inOrder.slice(0, MOST_TO_PICK).map(({ id }) => id));
  const questions = copied.map(({ question }) => question);
  const texts = listQuestionTexts({ content: toJson({ questions }) });

  return {
    data: {
      questions: questions.map((question) => ({
        choices:
          question.format === "multipleChoice"
            ? question.content.options.map(({ text }) => text)
            : [],
        itemId: question.itemId ?? "",
        text: texts.get(question.id) ?? "",
      })),
      skillId,
      skills: skillIds.flatMap((id) => {
        const name = names.find((row) => row.id === id)?.name;
        return name ? [{ id, name }] : [];
      }),
    },
    status: "ready",
  };
}

const inTest = z.strictObject({ assignmentId: uuidSchema() });

export const makeTest = defineSchoolTask({
  input: z.strictObject({
    classSubjectId: uuidSchema(),
    /** The year's first, which finds out what each student brings. */
    isFirst: z.boolean(),
    title: z.string(),
  }),
  name: "makeTest",
  output: draftTest.output,
  run: makeTestDraft,
});

export const swapQuestion = defineSchoolTask({
  input: inTest.extend({ questionId: uuidSchema() }),
  name: "swapQuestion",
  output: z.object({}),
  run: async (asked) => {
    const answer = await swapTestQuestion(asked);
    return answer.status === "ready" ? { data: {}, status: "ready" } : answer;
  },
});

export const openTestBank = defineSchoolTask({
  input: inTest.extend({ skillId: uuidSchema().optional() }),
  name: "openTestBank",
  output: testBankSchema,
  run: readTestBank,
});
