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

vi.mock("@zoonk/core/users/get-session", () => import("@/_test-utils/account-session"));
vi.mock("next/headers", () => import("@/_test-utils/request-headers"));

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
  askForCodeByAddress: {
    input: () => ({ address: "nobody@example.com", attemptId: randomUUID() }),
  },
  askForFamilyCode: { input: () => ({ link: "made-up" }), says: "NOT_FOUND" },
  askForNewContact: {
    ...MOTHER,
    input: ({ home: { personId } }) => ({ address: "not an address", personId }),
    says: "unreadable",
  },
  askForStops: {
    ...TEACHER,
    input: ({ home: { classSubjectId } }) => ({
      asks: [{ age: 11, classSubjectId, gradeKey: "6", itemIds: [], skillIds: [] }],
    }),
  },
  askForStudentCode: { input: () => ({ address: "nobody@example.com", attemptId: randomUUID() }) },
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
  hearMyAnswer: { ...MOTHER, files: [noise], input: ({ deliveryId }) => ({ deliveryId }) },
  leaveDevice: {},
  openKeptDay: TEACHER,
  openMyDay: STUDENT,
  openMySubject: { ...STUDENT, input: inSubject },
  openMySubjects: STUDENT,
  openPaths: { ...TEACHER, input: ({ home: { classId } }) => ({ classId }) },
  openReport: { ...MOTHER, input: ({ home: { personId } }) => ({ personId }) },
  openRoom: {
    ...TEACHER,
    input: (world) => ({ ...inSubject(world), classId: world.home.classId }),
  },
  openTestRoom: { ...TEACHER, input: inWork },
  openTown: { as: "townOffice" },
  openTownSchool: { as: "townOffice", input: ({ home: { schoolId } }) => ({ schoolId }) },
  proveNewContact: {
    ...MOTHER,
    input: ({ home: { personId } }) => ({ address: "maya@example.com", code: "123456", personId }),
    says: "gone",
  },
  readPhotoText: {
    ...STUDENT,
    input: ({ home: { given } }) => ({ name: "a.webp", workId: given.workId }),
  },
  seeFamilyDoor: {},
  sendAnswerFile: {
    ...MOTHER,
    files: [new File([], "empty.txt")],
    input: ({ deliveryId }) => ({ deliveryId }),
    says: "unreadable",
  },
  sendBoardPhoto: {
    ...TEACHER,
    files: [text],
    input: ({ home: { classSubjectId } }) => ({
      classSubjectId,
      day: "2026-09-14",
      photoId: randomUUID(),
      slot: 1,
    }),
    says: "unreadable",
  },
  sendPieceOfVoice: {
    ...STUDENT,
    files: [noise],
    input: ({ home: { given } }) => ({ attemptId: randomUUID(), number: 0, workId: given.workId }),
    says: "unreadable",
  },
  sendSpokenLine: {
    ...STUDENT,
    files: [noise],
    input: ({ home: { given } }) => ({
      attemptId: randomUUID(),
      durationMs: 1000,
      stepId: given.stepId,
      workId: given.workId,
    }),
    says: "unreadable",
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
  signInStudentByEmail: {
    input: () => ({
      address: "nobody@example.com",
      attemptId: randomUUID(),
      code: "123456",
      isSharedDevice: null,
      schoolId: null,
    }),
    says: "gone",
  },
  signInWithPictures: {
    input: () => ({ classCode: "NOPE", given: "sun", isSharedDevice: true, number: 1 }),
    says: "NOT_FOUND",
  },
  signInWithScan: { input: () => ({ isSharedDevice: true, link: "made-up" }), says: "NOT_FOUND" },
  signOutEverywhere: { as: "father" },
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
