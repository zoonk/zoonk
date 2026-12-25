import { randomUUID } from "node:crypto";
import { type AiExit, watchAiExits } from "@zoonk/ai/ai-lock";
import { explainWrongAnswer } from "@zoonk/ai/tasks/grading/explain-wrong-answer";
import { gradeTypedAnswer } from "@zoonk/ai/tasks/grading/grade-typed-answer";
import { checkStudentDanger } from "@zoonk/ai/tasks/schools/student-danger";
import { type Filter, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { typedGrade } from "../../lesson-player/_test-utils/typed-grade";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { changeSchool } from "../access/run-school-capability";
import { unseal } from "../access/seal";
import { workInSchool } from "../access/work-in-school";
import { seenWordsSchema } from "../safety/open-asks";
import { AI_TOOLS } from "../schools/school-settings";
import { giveWork } from "../work/give-work";
import { addWorkFile, handIn } from "../work/hand-in";
import { startLesson } from "../work/play-lesson";
import { checkStudentAnswer } from "../work/student-lesson";
import { askAboutStudent } from "./ask-about-student";
import { explainGivenAnswer } from "./help-with-answer";

vi.mock("@zoonk/ai/tasks/grading/grade-typed-answer", { spy: true });
vi.mock("@zoonk/ai/tasks/grading/explain-wrong-answer", { spy: true });
vi.mock("@zoonk/ai/tasks/schools/student-danger", { spy: true });

/** What each model said, in words that would be easy to find anywhere they were kept. */
const SAID = {
  danger: { needsPerson: true, reason: "zzdanger seems depressed" },
  explanation: "zzexplained the cloud is bigger",
  feedback: "zzgraded not quite",
};

const exits: AiExit[] = [];
let stop: () => void;
let workId: string;
let world: SchoolWorld;

function inSchool<T>(run: Parameters<typeof workInSchool<T>>[1]) {
  return workInSchool(world.home.schoolId, run);
}

/** Everything a school can turn on is on. */
async function turnAllOn() {
  const where = { id: world.home.schoolId } satisfies Filter<"schools">;
  const { settings } = foundRow(await db.query.schools.findFirst({ where }));

  await db
    .update(tables.schools)
    .set({
      settings: {
        ...(settings as object),
        ai: { "6": "on" },
        aiTools: Object.fromEntries(AI_TOOLS.map((tool) => [tool, true])),
      },
    })
    .where(matching.schools(where));
}

/** A lesson where a model reads an answer, looks for danger in it and explains a miss. */
async function playWithAi() {
  vi.mocked(gradeTypedAnswer).mockResolvedValueOnce(
    typedGrade({ feedback: SAID.feedback, isCorrect: false, score: 0.2 }),
  );

  vi.mocked(checkStudentDanger).mockResolvedValueOnce({ data: SAID.danger } as unknown as Awaited<
    ReturnType<typeof checkStudentDanger>
  >);

  vi.mocked(explainWrongAnswer).mockResolvedValueOnce({
    data: { explanation: SAID.explanation },
  } as Awaited<ReturnType<typeof explainWrongAnswer>>);

  const { assignmentId, lessonId, stepId } = world.home.given;

  await inSchool(({ db: client }) =>
    client.delete(tables.works).where(eq(tables.works.assignmentId, assignmentId)),
  );

  await world.signIn("student");
  const started = await changeSchool(startLesson, { assignmentId, lessonId, version: 1 });

  if (started.status !== "ready") {
    throw new Error(`Expected the lesson to start, not ${started.status}`);
  }

  const { runId } = started.data.run;
  const typed = world.course.first.steps.find((step) => step.kind === "typedAnswer");
  const said = { attemptId: randomUUID(), durationMs: 6000, workId: runId };

  await checkStudentAnswer({
    ...said,
    answer: { kind: "typedAnswer", text: "nobody would notice if I left" },
    stepId: typed?.id ?? "",
  });

  await checkStudentAnswer({
    ...said,
    answer: { kind: "check", optionId: "size" },
    attemptId: randomUUID(),
    stepId,
  });

  await explainGivenAnswer({ stepId, workId: runId });

  for (const task of [gradeTypedAnswer, checkStudentDanger, explainWrongAnswer]) {
    expect(task).toHaveBeenCalledOnce();
  }

  return runId;
}

/** What `/settings/ai` says AI never does in any school, one test for each of its lines. */
describe("with everything a school can turn on, AI", () => {
  beforeAll(async () => {
    world = await makeSchoolWorld();
    stop = watchAiExits((exit) => exits.push(exit));
    await turnAllOn();
    workId = await playWithAi();
  });

  afterAll(() => stop());

  it("never gives a final grade", async () => {
    const { enrollmentId } = world.home;

    const [marks, results, points] = await Promise.all([
      inSchool(({ db: client }) =>
        client.$count(
          tables.marks,
          matching.marks({ changedById: { isNull: true }, enrollmentId }),
        ),
      ),
      inSchool(({ db: client }) => client.query.termResults.findMany({ where: { enrollmentId } })),
      inSchool(({ db: client }) =>
        client.query.workAnswers.findMany({ columns: { points: true }, where: { workId } }),
      ),
    ]);

    expect(marks).toBe(0);
    expect(results).toStrictEqual([]);
    expect(points).toStrictEqual([{ points: null }, { points: null }]);
  });

  it("never labels a student", async () => {
    const { personId } = world.home;

    const [notes, person, concerns] = await Promise.all([
      inSchool(({ db: client }) =>
        client.$count(
          tables.personNotes,
          matching.personNotes({ personId, writtenById: { isNull: true } }),
        ),
      ),
      inSchool(({ db: client }) =>
        client.query.schoolPeople.findFirst({ where: { id: personId } }),
      ),
      inSchool(({ db: client }) => client.query.concerns.findMany({ where: { personId } })),
    ]);

    // The people the school named read the student's own words, and nothing of what a model made of them.
    const seen = concerns?.flatMap((concern) => seenWordsSchema.parse(concern.seen));

    expect(seen?.map(({ words }) => unseal(words))).toStrictEqual([
      "nobody would notice if I left",
    ]);

    const rows = { concerns: concerns?.map((concern) => ({ ...concern, seen: null })), person };

    expect(JSON.stringify(rows)).not.toMatch(/zz|depress/u);
    expect(notes).toBe(0);
  });

  it("never learns from their work", async () => {
    const about = { analytics: { contentScope: "personal" as const }, question: "Why?" };
    const stopped: string[] = [];

    await world.as("student", () =>
      askAboutStudent({
        ask: async () => {
          const calls = await Promise.allSettled([
            checkStudentDanger({ ...about, words: "It rained" }),
            explainWrongAnswer({
              ...about,
              answer: "It rained",
              correctAnswer: "The sun",
              country: null,
              language: "en",
              targetLanguage: null,
            }),
          ]);

          stopped.push(
            ...calls.map((call) => (call.status === "rejected" ? String(call.reason) : "")),
          );
        },
        workId,
      }),
    );

    // The lock turns away a call that may keep or train on anything, so one that got as far as the
    // tests' own stop carried both promises.
    expect(stopped).toHaveLength(2);
    expect(stopped.filter((why) => !why.includes("disabled during tests"))).toStrictEqual([]);
  });

  it("never reads a face or a mood", async () => {
    const { classSubjectId, enrollmentId } = world.home;

    const given = await world.as("mathTeacher", () =>
      changeSchool(giveWork, {
        classSubjectId,
        dueOn: null,
        enrollmentIds: [enrollmentId],
        work: { accepts: ["photo", "voice"], kind: "file", prompt: "", title: "My two plants" },
      }),
    );

    if (given.status !== "ready") {
      throw new Error(`Expected the work to be given, not ${given.status}`);
    }

    const { assignmentId } = given.data;
    exits.length = 0;

    await world.as("student", async () => {
      for (const ending of ["webp", "weba"] as const) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- One file after another, as a student adds them.
        await changeSchool(addWorkFile, { assignmentId, ending });
      }

      await expect(
        changeSchool(handIn, { assignmentId, over: [""], text: null }),
      ).resolves.toMatchObject({ status: "ready" });
    });

    expect(exits).toStrictEqual([]);
  });
});
