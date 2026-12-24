import { randomUUID } from "node:crypto";
import { sendToDoor } from "@/_test-utils/school-door";
import { CAPABILITY_CASES } from "@zoonk/core/schools/_test-utils/capability-cases";
import {
  LIFE_FOR_EVERY_CHILD,
  type Persona,
  type SchoolWorld,
  makeSchoolWorld,
} from "@zoonk/core/schools/_test-utils/school-world";
import { signOutOfSchool } from "@zoonk/core/schools/_test-utils/sign-in";
import { ANA, makeTestSchool } from "@zoonk/core/schools/_test-utils/test-school";
import { SCHOOL_TASKS } from "@zoonk/core/schools/phone/school-tasks";
import { forbidAi } from "@zoonk/testing/forbid-ai";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { z } from "zod";

vi.mock("@zoonk/core/users/get-session", () => ({ getSession: vi.fn() }));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => new Map()),
  headers: vi.fn(async () => new Headers()),
}));

vi.mock("@zoonk/mailer", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  sendEmail: async () => ({ data: new Response(), error: null }),
}));

const errorSchema = z.object({
  error: z.object({ code: z.string(), details: z.object({ reason: z.string() }).optional() }),
});

type TaskCase = {
  as?: Persona;
  files?: readonly File[];
  input?: (world: SchoolWorld) => unknown;
  /** What it answers: `ready`, the reason it's refused for, or the error's code. */
  says?: string;
};

const TEACHER = { as: "mathTeacher" } as const;
const STUDENT = { as: "student" } as const;
const MOTHER = { as: "motherByPhone" } as const;

const text = new File(["Our river is long."], "river.txt", { type: "text/plain" });
const noise = new File([new Uint8Array(8)], "voice.m4a", { type: "audio/mp4" });

const inSubject = ({ home: { classSubjectId } }: SchoolWorld) => ({ classSubjectId });
const inSchool = ({ home: { schoolId } }: SchoolWorld) => ({ schoolId });
const inWork = ({ home: { given } }: SchoolWorld) => ({ assignmentId: given.assignmentId });

/** One for each task, by someone it's for. A new one joins it, so nothing ships that an app can't read. */
const CASES: Record<string, TaskCase> = {
  acceptInvitation: {
    as: "principal",
    input: () => ({ code: null, proof: { link: "made-up" } }),
    says: "NOT_FOUND",
  },
  answerAboutSchool: {
    ...TEACHER,
    input: (world) => ({
      ...inSchool(world),
      language: "en",
      query: {
        by: "class",
        classIds: [],
        gradeKeys: [],
        kind: "students",
        point: null,
        subjectKeys: [],
        termKey: null,
        topic: null,
        when: null,
      },
    }),
  },
  // No model answers in a test, and what it couldn't read is said as that.
  askAboutSchool: {
    ...TEACHER,
    input: (world) => ({ ...inSchool(world), language: "en", said: "How many came today?" }),
    says: "failed",
  },
  askForCodeByAddress: {
    input: () => ({ address: "nobody@example.com", attemptId: randomUUID() }),
  },
  askForFamilyCode: { input: () => ({ link: "made-up" }), says: "NOT_FOUND" },
  askForNewContact: {
    ...MOTHER,
    input: ({ home: { personId } }) => ({ address: "not an address", personId }),
    says: "unreadable",
  },
  askForOwnLessons: {
    ...TEACHER,
    input: (world) => ({
      ...inSubject(world),
      gradeKey: "6",
      mayUse: true,
      text: "Our river is long.",
      title: "Our river",
      topics: [{ canDo: "Say how long it is", itemId: null, title: "Our river" }],
    }),
  },
  askForTestQuestion: {
    ...TEACHER,
    input: (world) => ({ ...inWork(world), skillId: randomUUID() }),
    says: "notATest",
  },
  askToChangePlan: {
    ...TEACHER,
    input: ({ home: { sessionId } }) => ({ revision: 0, said: "Shorter", sessionId }),
    says: "NOT_FOUND",
  },
  askWhyWrong: {
    ...STUDENT,
    input: ({ home: { given } }) => ({ stepId: given.stepId, workId: given.workId }),
  },
  checkLessonAnswer: {
    ...STUDENT,
    input: ({ home }) => {
      const test = CAPABILITY_CASES.answerGivenLesson;
      return test?.input(home, {} as SchoolWorld);
    },
  },
  findClass: { input: () => ({ code: "NOPE" }), says: "NOT_FOUND" },
  findPlanForSkill: {
    ...TEACHER,
    input: (world) => ({ ...inSubject(world), skillId: randomUUID() }),
  },
  findTopics: { ...TEACHER, input: (world) => ({ ...inSchool(world), typed: "ratios" }) },
  handInForThem: {
    ...TEACHER,
    files: [],
    input: (world) => ({ ...inWork(world), enrollmentId: world.home.enrollmentId }),
    says: "notTheirs",
  },
  hearMyAnswer: { ...MOTHER, files: [noise], input: ({ deliveryId }) => ({ deliveryId }) },
  leaveDevice: {},
  listFileClasses: { ...TEACHER, input: inSchool },
  listPlanNews: TEACHER,
  listPlans: { ...TEACHER, input: ({ home: { classId } }) => ({ classId }) },
  listTextsToGive: { ...TEACHER, input: inSubject },
  listWhatsNext: TEACHER,
  makeTest: {
    ...TEACHER,
    input: (world) => ({ ...inSubject(world), isFirst: false, title: "Rivers" }),
  },
  openGiveMenu: { ...TEACHER, input: inSubject },
  openInvitation: { input: () => ({ proof: { link: "made-up" } }), says: "NOT_FOUND" },
  openItemStanding: {
    ...TEACHER,
    input: (world) => ({ ...inSubject(world), itemId: world.home.ownItemId, taughtItemIds: [] }),
  },
  openKeptDay: TEACHER,
  openLibrary: { ...TEACHER, input: inSchool },
  openLibraryItem: {
    ...TEACHER,
    input: (world) => ({ ...inSchool(world), ...inSubject(world), itemId: world.home.ownItemId }),
  },
  openMyDay: STUDENT,
  openMySubject: { ...STUDENT, input: inSubject },
  openMySubjects: STUDENT,
  openOwnSearch: { ...STUDENT, input: () => ({ language: "en" }) },
  openPlan: { ...TEACHER, input: ({ home: { sessionId } }) => ({ sessionId }) },
  openPlanDraft: {
    ...TEACHER,
    input: (world) => ({ ...inSubject(world), gradeKey: null, itemId: world.home.ownItemId }),
  },
  openReport: { ...MOTHER, input: ({ home: { personId } }) => ({ personId }) },
  openRoom: {
    ...TEACHER,
    input: (world) => ({ ...inSubject(world), classId: world.home.classId }),
  },
  openSearch: { ...TEACHER, input: (world) => ({ ...inSchool(world), language: "en" }) },
  openTestBank: { ...TEACHER, input: inWork, says: "given" },
  openTestRoom: { ...TEACHER, input: inWork },
  openToGive: {
    ...TEACHER,
    input: (world) => ({ ...inSubject(world), lessonId: world.home.given.nextLessonId }),
  },
  openTraining: { ...TEACHER, input: (world) => ({ ...inSchool(world), language: "en" }) },
  openTrainingLesson: {
    ...TEACHER,
    input: (world) => ({ ...inSchool(world), courseId: randomUUID(), lessonId: randomUUID() }),
    says: "NOT_FOUND",
  },
  openWeek: { ...TEACHER, input: () => ({ day: "2026-09-16", firstWeekday: 1 }) },
  proveNewContact: {
    ...MOTHER,
    input: ({ home: { personId } }) => ({ address: "maya@example.com", code: "123456", personId }),
    says: "gone",
  },
  proveSecondStep: { ...TEACHER, input: () => ({ code: "123456" }), says: "gone" },
  readPhotoText: {
    ...STUDENT,
    input: ({ home: { given } }) => ({ name: "a.webp", workId: given.workId }),
  },
  sayContentIsWrong: {
    ...TEACHER,
    input: (world) => ({
      ...inSubject(world),
      itemId: world.home.ownItemId,
      message: "It isn't about our river",
      platform: "ios",
    }),
    says: "NOT_FOUND",
  },
  searchLibrary: {
    ...TEACHER,
    input: (world) => ({ ...inSchool(world), place: "US-TX", typed: "river" }),
  },
  seeFamilyDoor: {},
  sendAnswerFile: {
    ...MOTHER,
    files: [new File([], "empty.txt")],
    input: ({ deliveryId }) => ({ deliveryId }),
    says: "unreadable",
  },
  sendPieceOfVoice: {
    ...STUDENT,
    files: [noise],
    input: ({ home: { given } }) => ({ attemptId: randomUUID(), number: 0, workId: given.workId }),
    says: "unreadable",
  },
  sendSecondStepCode: { ...STUDENT, says: "UNAUTHORIZED" },
  sendTeacherFile: {
    ...TEACHER,
    files: [text],
    input: (world) => ({ ...inSubject(world), gradeKey: "6" }),
    says: "failed",
  },
  sendTestSheet: {
    ...TEACHER,
    files: [],
    input: (world) => ({
      ...inWork(world),
      answers: [],
      at: "2026-09-16T14:00:00.000Z",
      by: world.staffId("mathTeacher"),
      enrollmentId: world.home.enrollmentId,
      sheet: 1,
    }),
    says: "notATest",
  },
  sendWorkFile: { ...STUDENT, files: [text], input: inWork, says: "notForYou" },
  signInFamily: {
    input: () => ({ code: "123456", joinsAccount: false, link: "made-up" }),
    says: "NOT_FOUND",
  },
  signInFamilyByAddress: {
    input: () => ({
      address: "nobody@example.com",
      attemptId: randomUUID(),
      code: "123456",
      joinsAccount: false,
    }),
    says: "gone",
  },
  signInWithPictures: {
    input: () => ({ classCode: "NOPE", given: "sun", isSharedDevice: true, number: 1 }),
    says: "NOT_FOUND",
  },
  signInWithScan: { input: () => ({ isSharedDevice: true, link: "made-up" }), says: "NOT_FOUND" },
  signOutEverywhere: { as: "father" },
  swapQuestion: {
    ...TEACHER,
    input: (world) => ({ ...inWork(world), questionId: randomUUID() }),
    says: "nothingElse",
  },
  whoAmI: TEACHER,
  writeToZoonk: {
    ...TEACHER,
    input: (world) => ({ ...inSchool(world), message: "The bell is wrong", platform: "android" }),
  },
};

function toSaid({ body, status }: Awaited<ReturnType<typeof sendToDoor>>): string {
  if (status === 200) {
    return "ready";
  }

  const { code, details } = errorSchema.parse(body).error;
  return details?.reason ?? code;
}

describe("what a phone asks for that isn't one capability", () => {
  let world: SchoolWorld;

  beforeAll(async () => {
    world = await makeSchoolWorld({ life: LIFE_FOR_EVERY_CHILD });
  });

  const run = async (name: string, { as, files, input }: TaskCase) => {
    forbidAi();

    const ask = () => sendToDoor(name, { files, input: input?.(world) ?? {}, key: randomUUID() });

    if (!as) {
      signOutOfSchool();
    }

    return toSaid(await (as ? world.as(as, ask) : ask()));
  };

  it("has a case for each", () => {
    expect(Object.keys(CASES).toSorted()).toStrictEqual(
      SCHOOL_TASKS.map(({ name }) => name).toSorted(),
    );
  });

  it.each(Object.entries(CASES))("answers %s", async (name, test) => {
    await expect(run(name, test)).resolves.toBe(test.says ?? "ready");
  });

  it("answers a student in the middle of a test with what an app can read", async () => {
    forbidAi();
    const school = await makeTestSchool();
    const assignmentId = await school.give([{ kind: "way", way: "screens" }]);

    const [started, seen] = await school.asStudent(ANA, async () => [
      await sendToDoor("startTest", { input: { assignmentId }, key: randomUUID() }),
      await sendToDoor("seeTestToTake", { input: { assignmentId } }),
    ]);

    expect(started?.status).toBe(200);
    expect(seen).toMatchObject({ body: { data: { open: { questions: [{}, {}, {}] } } } });
  });

  it("is nobody's who isn't signed in, except to get in", async () => {
    const asked = SCHOOL_TASKS.filter(({ beforeSignIn }) => !beforeSignIn);

    const said = await Promise.all(
      asked.map(async ({ name }) => ({
        name,
        said: await run(name, { ...CASES[name], as: undefined }),
      })),
    );

    expect(said.filter((one) => one.said !== "UNAUTHORIZED")).toStrictEqual([]);
  });
});
