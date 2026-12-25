import { randomUUID } from "node:crypto";
import { type AiExit, watchAiExits } from "@zoonk/ai/ai-lock";
import { explainWrongAnswer } from "@zoonk/ai/tasks/grading/explain-wrong-answer";
import { gradeTypedAnswer } from "@zoonk/ai/tasks/grading/grade-typed-answer";
import { checkStudentDanger } from "@zoonk/ai/tasks/schools/student-danger";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import {
  languageLessonFixture,
  playableLessonFixture,
} from "@zoonk/testing/fixtures/playable-lessons";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { typedGrade } from "../../lesson-player/_test-utils/typed-grade";
import { assignScene } from "../../lesson-player/_utils/shown-step-options";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { changeSchool } from "../access/run-school-capability";
import { workInSchool } from "../access/work-in-school";
import { type AiHelp } from "../places/place-schema";
import { answerScreen } from "../work/_test-utils/answer-screen";
import { openClassLesson } from "../work/give-lesson";
import { loadGivenLesson } from "../work/given-lesson";
import { getWorkSeed } from "../work/hold-work";
import { startLesson } from "../work/play-lesson";
import { checkStudentAnswer, finishStudentLesson, getStudentLesson } from "../work/student-lesson";
import { explainGivenAnswer, readWaitingAnswer } from "./help-with-answer";
import { AI_CONSENT } from "./may-use-ai";
import { watchWords } from "./watch-words";

vi.mock("@zoonk/ai/tasks/grading/grade-typed-answer", { spy: true });
vi.mock("@zoonk/ai/tasks/grading/explain-wrong-answer", { spy: true });
vi.mock("@zoonk/ai/tasks/schools/student-danger", { spy: true });

const exits: AiExit[] = [];
const WORDS = "a fog that says maybe";

let stop: () => void;
let world: SchoolWorld;

function inSchool<T>(run: Parameters<typeof workInSchool<T>>[1]) {
  return workInSchool(world.home.schoolId, run);
}

async function setHelp(help: AiHelp | null, place = "US-TX") {
  const { settings } = foundRow(
    await db.query.schools.findFirst({
      columns: { settings: true },
      where: { id: world.home.schoolId },
    }),
  );

  await db
    .update(tables.schools)
    .set({ place, settings: { ...(settings as object), ai: help ? { "6": help } : {} } })
    .where(eq(tables.schools.id, world.home.schoolId));
}

function sayNo(change: { answer?: boolean; withdrawnAt?: Date | null } = {}) {
  const { personId } = world.home;

  return inSchool(({ db: client }) =>
    client
      .insert(tables.schoolConsents)
      .values({
        answer: false,
        answeredAt: new Date(),
        answeredBy: "Maya Moss",
        personId,
        proof: {},
        purpose: AI_CONSENT,
        ...change,
      })
      .onConflictDoUpdate({
        set: { answer: false, withdrawnAt: null, ...change },
        target: [tables.schoolConsents.personId, tables.schoolConsents.purpose],
      })
      .returning()
      .then(foundRow),
  );
}

function setYear(state: "closed" | "open") {
  return inSchool(({ db: client }) => client.update(tables.schoolYears).set({ state }));
}

function openClass(openUntil: Date | null) {
  const { classSubjectId } = world.home;

  return inSchool(async ({ db: client }) => {
    await client
      .delete(tables.classSessions)
      .where(eq(tables.classSessions.classSubjectId, classSubjectId));

    await client
      .insert(tables.classSessions)
      .values({ classSubjectId, day: new Date(), openUntil });
  });
}

async function openLesson() {
  const { assignmentId, lessonId } = world.home.given;

  await inSchool(({ db: client }) =>
    client.delete(tables.works).where(eq(tables.works.assignmentId, assignmentId)),
  );

  await world.signIn("student");
  const started = await changeSchool(startLesson, { assignmentId, lessonId, version: 1 });

  if (started.status !== "ready") {
    throw new Error(`Expected the lesson to start, not ${started.status}`);
  }

  const typed = world.course.first.steps.find((step) => step.kind === "typedAnswer");
  return { typedId: typed?.id ?? "", workId: started.data.run.runId };
}

function answer(
  { stepId, workId }: { stepId: string; workId: string },
  given: Parameters<typeof checkStudentAnswer>[0]["answer"],
) {
  return checkStudentAnswer({
    answer: given,
    attemptId: randomUUID(),
    durationMs: 6000,
    stepId,
    workId,
  });
}

/** Gives the class a lesson and has the student get right every screen a right answer can be made up for. */
async function answerRight(lessonId: string) {
  const { classId, classSubjectId, enrollmentId } = world.home;
  const lesson = await loadGivenLesson({ lessonId, version: 1 });

  if (!lesson) {
    throw new Error("Expected the lesson to play.");
  }

  const assignment = await inSchool(({ db: client }) =>
    openClassLesson({
      classId,
      classSubjectId,
      db: client,
      lesson,
      until: new Date(Date.now() + MS_PER_HOUR),
      version: 1,
    }),
  );

  await world.signIn("student");

  const started = await changeSchool(startLesson, {
    assignmentId: assignment?.id ?? "",
    lessonId,
    version: 1,
  });

  if (started.status !== "ready") {
    throw new Error(`Expected the lesson to start, not ${started.status}`);
  }

  const { runId: workId } = started.data.run;
  const seed = getWorkSeed({ enrollmentId, lessonId, round: 1 });

  const answers = lesson.steps.flatMap((step) => {
    const { right } = answerScreen(
      assignScene({ language: lesson.language, seed: `${seed}:${step.id}`, step }),
    );

    const screen = step.kind === "activity" ? step.content.template : step.kind;

    return right
      ? [
          answer({ stepId: step.id, workId }, right).then((said) => ({
            screen,
            status: said.status,
          })),
        ]
      : [];
  });

  return Promise.all(answers);
}

describe("a model hearing about a student", () => {
  beforeAll(async () => {
    world = await makeSchoolWorld();
  });

  beforeEach(async () => {
    exits.length = 0;
    stop = watchAiExits((exit) => exits.push(exit));
    await Promise.all([setHelp(null), sayNo({ answer: true }), openClass(null)]);
  });

  afterEach(() => stop());

  it.each([
    { name: "the school never turned it on", set: () => setHelp(null) },
    { name: "the school turned it off", set: () => setHelp("off") },
    { name: "the family said no", set: () => Promise.all([setHelp("on"), sayNo()]) },
    {
      name: "the family took their yes back",
      set: () => Promise.all([setHelp("on"), sayNo({ answer: true, withdrawnAt: new Date() })]),
    },
    {
      name: "it's only with the teacher, who has nothing open",
      set: () => setHelp("with-teacher"),
    },
    {
      name: "it's only with the teacher, whose class ended",
      set: () =>
        Promise.all([setHelp("with-teacher"), openClass(new Date(Date.now() - MS_PER_HOUR))]),
    },
    {
      name: "the country allows it only with the teacher, whatever the school asked",
      set: () => setHelp("on", "BR"),
    },
  ])("doesn't happen when $name", async ({ set }) => {
    await set();
    const { typedId, workId } = await openLesson();
    const { stepId } = world.home.given;

    await expect(
      answer({ stepId: typedId, workId }, { kind: "typedAnswer", text: WORDS }),
    ).resolves.toMatchObject({ result: { checked: false, waitsForTeacher: true } });

    await answer({ stepId, workId }, { kind: "check", optionId: "size" });

    await expect(explainGivenAnswer({ stepId, workId })).resolves.toBeNull();
    expect(exits).toStrictEqual([]);
  });

  it.each([
    { name: "the school turned it on", set: () => setHelp("on") },
    {
      name: "the family took their no back",
      set: () => Promise.all([setHelp("on"), sayNo({ withdrawnAt: new Date() })]),
    },
    {
      name: "a teacher has the class open",
      set: () =>
        Promise.all([setHelp("with-teacher"), openClass(new Date(Date.now() + MS_PER_HOUR))]),
    },
  ])("is one call, asked once, when $name", async ({ set }) => {
    await set();
    const { typedId, workId } = await openLesson();
    const said = { stepId: typedId, workId };

    // Tests stop every call right after the lock, so the answer stays with the teacher.
    await expect(answer(said, { kind: "typedAnswer", text: WORDS })).resolves.toMatchObject({
      result: { waitsForTeacher: true },
    });

    expect(new Set(exits)).toStrictEqual(new Set(["gateway"]));

    exits.length = 0;
    await answer(said, { kind: "typedAnswer", text: WORDS });

    expect(exits).toStrictEqual([]);
  });

  it("stops with the year, for an answer already waiting too", async () => {
    await setHelp("on");
    const { typedId, workId } = await openLesson();
    const said = { stepId: typedId, workId };
    await setHelp("off");
    await answer(said, { kind: "typedAnswer", text: WORDS });
    await setHelp("on");
    await setYear("closed");

    await expect(readWaitingAnswer(said)).resolves.toBeNull();
    expect(exits).toStrictEqual([]);

    await setYear("open");
  });

  it("answers at once when a model may read it, and sends no name", async () => {
    await setHelp("on");

    vi.mocked(gradeTypedAnswer).mockResolvedValueOnce(
      typedGrade({ feedback: "Yes: it maps chances.", isCorrect: true, score: 1 }),
    );

    const { typedId, workId } = await openLesson();

    await expect(
      answer({ stepId: typedId, workId }, { kind: "typedAnswer", text: WORDS }),
    ).resolves.toMatchObject({
      result: { checked: true, feedback: "Yes: it maps chances.", isCorrect: true },
    });

    const sent = JSON.stringify(vi.mocked(gradeTypedAnswer).mock.calls);

    expect(sent).toContain(WORDS);
    expect(sent).not.toMatch(/Ava|Moss/u);
    expect(sent).not.toContain(world.home.personId);

    await expect(
      inSchool(({ db: client }) =>
        client.query.workAnswers.findMany({ where: { questionKey: typedId } }),
      ),
    ).resolves.toMatchObject([{ markedById: null, verdict: "right" }]);
  });

  it("sends an answer with nobody's name in it, to whoever grades it and whoever looks for danger", async () => {
    await setHelp("on");
    vi.mocked(gradeTypedAnswer).mockClear();
    vi.mocked(checkStudentDanger).mockClear();

    vi.mocked(gradeTypedAnswer).mockImplementationOnce(async ({ answer: said }) =>
      typedGrade({ feedback: `Right, ${said.split(" ")[0]}.`, isCorrect: true, score: 1 }),
    );

    const { typedId, workId } = await openLesson();

    // Whoever it's about comes back in what the student reads.
    await expect(
      answer({ stepId: typedId, workId }, { kind: "typedAnswer", text: "ben says it's a fog" }),
    ).resolves.toMatchObject({ result: { feedback: "Right, ben.", isCorrect: true } });

    for (const task of [gradeTypedAnswer, checkStudentDanger]) {
      const sent = JSON.stringify(vi.mocked(task).mock.calls);

      expect(sent).toContain("a fog");
      expect(sent).not.toMatch(/\bben\b/iu);
    }
  });

  it("gives an answer back to the teacher when nobody could look for danger in it", async () => {
    await setHelp("on");

    vi.mocked(gradeTypedAnswer).mockResolvedValueOnce(
      typedGrade({ feedback: "Yes.", isCorrect: true, score: 1 }),
    );

    vi.mocked(checkStudentDanger).mockRejectedValueOnce(new Error("Bad gateway"));
    const { typedId, workId } = await openLesson();

    await answer({ stepId: typedId, workId }, { kind: "typedAnswer", text: WORDS });

    const read = () =>
      inSchool(({ db: client }) =>
        client.query.workAnswers
          .findFirst({ where: { questionKey: typedId, workId } })
          .then(foundRow),
      );

    const saved = await read();
    const rowId = saved?.id ?? "";
    const { schoolId } = world.home;

    expect(saved?.verdict).toBe("right");
    await expect(db.$count(tables.schoolDues, eq(tables.schoolDues.rowId, rowId))).resolves.toBe(1);

    vi.mocked(checkStudentDanger).mockRejectedValueOnce(new Error("Bad gateway"));
    await watchWords({ rowId, schoolId, tries: 5 });

    await expect(read()).resolves.toMatchObject({ markedById: null, verdict: "waiting" });
    await expect(db.$count(tables.schoolDues, eq(tables.schoolDues.rowId, rowId))).resolves.toBe(0);
  });

  it("is asked nothing about what code can judge, even when it may be", async () => {
    await setHelp("on");

    const lessons = await Promise.all([
      playableLessonFixture({
        lesson: { stage: "youngTeens" },
        steps: [
          "check",
          "multipleChoice",
          "fillBlank",
          "typedAnswer",
          ...Object.values(activityContentFixtures).map((content) => ({
            content,
            kind: "activity" as const,
          })),
        ],
      }),
      languageLessonFixture(),
    ]);

    await db
      .update(tables.lessons)
      .set({ stage: "youngTeens" })
      .where(eq(tables.lessons.id, lessons[1].lesson.id));

    const answered = await Promise.all(lessons.map(({ lesson }) => answerRight(lesson.id)));

    expect(answered.flat().length).toBeGreaterThan(20);
    expect(answered.flat().filter(({ status }) => status !== "checked")).toStrictEqual([]);
    expect(exits).toStrictEqual([]);
  }, 60_000);

  it("explains a miss once, and keeps it on the student's own answer alone", async () => {
    await setHelp("on");

    vi.mocked(explainWrongAnswer).mockResolvedValueOnce({
      data: { explanation: "The cloud is much bigger than the electron." },
    } as Awaited<ReturnType<typeof explainWrongAnswer>>);

    const { workId } = await openLesson();
    const { stepId } = world.home.given;
    await answer({ stepId, workId }, { kind: "check", optionId: "size" });

    const [first, second] = [
      await explainGivenAnswer({ stepId, workId }),
      await explainGivenAnswer({ stepId, workId }),
    ];

    expect(first).toBe("The cloud is much bigger than the electron.");
    expect(second).toBe(first);
    expect(explainWrongAnswer).toHaveBeenCalledOnce();

    await expect(
      db.$count(tables.answerExplanations, eq(tables.answerExplanations.stepId, stepId)),
    ).resolves.toBe(0);
  });

  it("looks for danger in typed words the first time a model reads them, to explain a miss too", async () => {
    await setHelp(null);
    const { typedId, workId } = await openLesson();
    const said = { stepId: typedId, workId };
    await answer(said, { kind: "typedAnswer", text: "nobody would notice if I left" });

    // Its teacher marked it before the school turned AI on.
    await inSchool(({ db: client }) =>
      client
        .update(tables.workAnswers)
        .set({ verdict: "wrong" })
        .where(eq(tables.workAnswers.questionKey, typedId)),
    );

    await setHelp("on");
    vi.mocked(checkStudentDanger).mockClear();

    vi.mocked(checkStudentDanger).mockResolvedValueOnce({
      data: { needsPerson: true },
    } as unknown as Awaited<ReturnType<typeof checkStudentDanger>>);

    vi.mocked(explainWrongAnswer).mockResolvedValueOnce({
      data: { explanation: "It maps chances." },
    } as Awaited<ReturnType<typeof explainWrongAnswer>>);

    await expect(explainGivenAnswer(said)).resolves.toBe("It maps chances.");
    expect(checkStudentDanger).toHaveBeenCalledOnce();

    await expect(
      inSchool(({ db: client }) =>
        client.$count(
          tables.concerns,
          matching.concerns({ personId: world.home.personId, why: "wroteSomething" }),
        ),
      ),
    ).resolves.toBe(1);
  });

  it("isn't needed for a whole day of lessons, which ends the same without it", async () => {
    const { assignmentId, courseId, nextLessonId, stepId } = world.home.given;
    const { typedId, workId } = await openLesson();
    const seen = await getStudentLesson({ assignmentId });

    expect(seen).toMatchObject({ data: { assignmentId, courseId }, status: "ready" });

    await answer({ stepId, workId }, { kind: "check", optionId: "size" });
    await answer({ stepId, workId }, { kind: "check", optionId: "likely" });
    await answer({ stepId: typedId, workId }, { kind: "typedAnswer", text: WORDS });

    await expect(
      finishStudentLesson({
        classSubjectId: world.home.classSubjectId,
        courseId,
        lessonId: world.home.given.lessonId,
        version: 1,
        workId,
      }),
    ).resolves.toMatchObject({
      finished: { right: 0, waiting: 1, wrong: 1 },
      next: { id: nextLessonId },
      status: "finished",
    });

    expect(exits).toStrictEqual([]);
  });
});
