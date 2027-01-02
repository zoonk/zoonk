import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { activityContentFixtures, drawnSort } from "@zoonk/testing/fixtures/activity-contents";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { playableStepContent } from "@zoonk/testing/fixtures/playable-step-contents";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { forbidAi } from "@zoonk/testing/forbid-ai";
import { MS_PER_DAY, MS_PER_MINUTE } from "@zoonk/utils/date";
import { beforeEach, describe, expect, it } from "vitest";
import { asSchool, schoolClassFixture } from "../../_test-utils/school-class";
import { appliedFixFixture } from "../../content-fixes/_test-utils/applied-fix";
import { lessonPlace } from "../../lesson-player/_test-utils/lesson-place";
import { type LessonStepAnswer } from "../../lesson-player/contract";
import { deleteRetiredSteps } from "../../library/lessons/lesson-versions";
import { readSkillLevels } from "../skills/read-skill-levels";
import {
  SCHOOL_ZONE,
  answerAs,
  finishAs,
  giveLesson,
  loadGiven,
  openNext,
  startAs,
} from "./_test-utils/play-given-lesson";
import { pinLesson } from "./give-lesson";
import { loadGivenRows } from "./given-lesson";
import { saveLessonPlace } from "./move-in-lesson";
import { openWords } from "./own-words";
import { decideAnswer } from "./record-answers";

const RIGHT: LessonStepAnswer = { kind: "check", optionId: "likely" };
const WRONG: LessonStepAnswer = { kind: "check", optionId: "size" };
const { check } = playableStepContent;
const { categorize } = activityContentFixtures;

type SchoolClass = Awaited<ReturnType<typeof schoolClassFixture>>;

function readWork({ schoolId }: SchoolClass, workId: string) {
  return asSchool(schoolId, (client) =>
    client.query.works
      .findFirst({ where: { id: workId }, with: { answers: { orderBy: { answeredAt: "asc" } } } })
      .then(foundRow),
  );
}

async function setUpLesson(
  steps: NonNullable<Parameters<typeof playableLessonFixture>[0]>["steps"] = [
    "explanation",
    "check",
  ],
  { students }: { students?: number } = {},
) {
  const [schoolClass, skill, { lesson, steps: rows }] = await Promise.all([
    schoolClassFixture({ students }),
    skillFixture(),
    playableLessonFixture({ steps }),
  ]);

  await lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id });

  const stepOf = (kind: string, version = 1) => {
    const step = rows.find((row) => row.kind === kind && row.version === version);

    if (!step) {
      throw new Error(`Expected a ${kind} screen`);
    }

    return step;
  };

  return { lesson, rows, schoolClass, skill, stepOf };
}

/** The writer replaces the lesson, as a fix or a better version does. */
async function replaceVersion(lessonId: string, content: object = check) {
  await db
    .update(tables.steps)
    .set({ retiredAt: new Date() })
    .where(matching.steps({ lessonId, retiredAt: { isNull: true } }));

  const { version } = foundRow(
    await db.query.steps.findFirst({ orderBy: { version: "desc" }, where: { lessonId } }),
  );

  const base = foundRow(await db.query.steps.findFirst({ where: { lessonId } }));

  return db
    .insert(tables.steps)
    .values({
      content,
      generatedAt: new Date(),
      kind: "check",
      lessonId,
      model: base.model,
      position: 0,
      promptVersion: base.promptVersion,
      runId: base.runId,
      version: version + 1,
    })
    .returning()
    .then(foundRow);
}

async function moveKey(step: { content: unknown; id: string; lessonId: string }) {
  const content = {
    ...check,
    options: check.options.map((option) => ({ ...option, isCorrect: option.id === "path" })),
  };

  await db.update(tables.steps).set({ content }).where(eq(tables.steps.id, step.id));

  await appliedFixFixture({
    changes: [{ fields: [], id: step.id, model: "Step", op: "set" }],
    unitId: step.lessonId,
  });
}

describe("a lesson given to a student", () => {
  beforeEach(forbidAi);

  it("keeps two versions of one lesson apart, on day eight too", async () => {
    const { lesson, schoolClass, stepOf } = await setUpLesson();
    const old = stepOf("check");
    const first = await giveLesson(schoolClass, { lessonId: lesson.id });
    const next = await replaceVersion(lesson.id);
    const second = await giveLesson(schoolClass, { lessonId: lesson.id, version: 2 });

    await asSchool(schoolClass.schoolId, async (client) => {
      const yearEnds = new Date(Date.now() + 200 * MS_PER_DAY);
      await pinLesson({ db: client, lessonId: lesson.id, version: 1, yearEnds });
      await pinLesson({ db: client, lessonId: lesson.id, version: 2, yearEnds });
    });

    const one = await startAs(schoolClass, first);
    const two = await startAs(schoolClass, second);

    expect(one.work.id).not.toBe(two.work.id);

    await answerAs(schoolClass, { answer: RIGHT, stepId: old.id, workId: one.work.id });
    await answerAs(schoolClass, { answer: WRONG, stepId: next.id, workId: two.work.id });

    // A screen of the other version is never part of this work.
    await expect(
      answerAs(schoolClass, { answer: RIGHT, stepId: old.id, workId: two.work.id }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(finishAs(schoolClass, first, { workId: one.work.id })).resolves.toMatchObject({
      finished: { right: 1, wrong: 0 },
      status: "finished",
    });

    await expect(readWork(schoolClass, two.work.id)).resolves.toMatchObject({ state: "started" });

    await replaceVersion(lesson.id);
    await deleteRetiredSteps({ now: new Date(Date.now() + 8 * MS_PER_DAY) });

    const later = await startAs(schoolClass, second, {
      now: new Date(Date.now() + 8 * MS_PER_DAY),
    });

    expect(later.work.id).toBe(two.work.id);

    expect(later.run.answers).toMatchObject([{ answer: WRONG, isCorrect: false, stepId: next.id }]);

    await answerAs(schoolClass, {
      answer: RIGHT,
      receivedAt: new Date(Date.now() + 8 * MS_PER_DAY),
      stepId: next.id,
      workId: two.work.id,
    });

    await expect(finishAs(schoolClass, second, { workId: two.work.id })).resolves.toMatchObject({
      finished: { right: 0, wrong: 1 },
      status: "finished",
    });

    await expect(startAs(schoolClass, first)).resolves.toMatchObject({ run: { replay: true } });
  });

  it("keeps a version for the 90 days a year that's over may stay open, then lets it go with its pin", async () => {
    const { lesson, schoolClass } = await setUpLesson();
    const yearEnds = new Date(Date.now() + MS_PER_DAY);

    await asSchool(schoolClass.schoolId, (client) =>
      pinLesson({ db: client, lessonId: lesson.id, version: 1, yearEnds }),
    );

    await replaceVersion(lesson.id);

    const sweepAfter = async (days: number) => {
      await deleteRetiredSteps({ now: new Date(yearEnds.getTime() + days * MS_PER_DAY) });
      return db.$count(tables.steps, matching.steps({ lessonId: lesson.id, version: 1 }));
    };

    await expect(sweepAfter(91)).resolves.toBeGreaterThan(0);
    await expect(sweepAfter(93)).resolves.toBe(0);

    await expect(
      db.$count(tables.lessonPins, eq(tables.lessonPins.lessonId, lesson.id)),
    ).resolves.toBe(0);
  });

  it("makes one assignment when thirty students open the class's next lesson in the same second", async () => {
    const { lesson, schoolClass } = await setUpLesson(undefined, { students: 30 });
    const students = Array.from({ length: 30 }, (_, index) => index);

    const opened = await Promise.all(
      students.map(async (student) => {
        const given = await openNext(schoolClass, { lessonId: lesson.id });
        return { given, started: await startAs(schoolClass, given, { student }) };
      }),
    );

    expect(new Set(opened.map(({ given }) => given.assignmentId)).size).toBe(1);
    expect(new Set(opened.map(({ started }) => started.work.id)).size).toBe(30);

    await expect(
      asSchool(schoolClass.schoolId, (client) =>
        client.query.assignments.findMany({ columns: { givenById: true, lessonVersion: true } }),
      ),
    ).resolves.toStrictEqual([{ givenById: null, lessonVersion: 1 }]);
  });

  it("goes on in one try from two tabs, and counts a double tap once", async () => {
    const { lesson, schoolClass, stepOf } = await setUpLesson();
    const given = await giveLesson(schoolClass, { lessonId: lesson.id });

    const [one, two] = await Promise.all([
      startAs(schoolClass, given),
      startAs(schoolClass, given),
    ]);

    expect(one.work.id).toBe(two.work.id);

    const press = {
      answer: RIGHT,
      attemptId: randomUUID(),
      stepId: stepOf("check").id,
      workId: one.work.id,
    };

    const [first, again] = await Promise.all([
      answerAs(schoolClass, press),
      answerAs(schoolClass, press),
    ]);

    expect(first).toStrictEqual(again);

    // The other tab, still on the question, answers it differently.
    await answerAs(schoolClass, { ...press, answer: WRONG, attemptId: randomUUID() });
    const work = await readWork(schoolClass, one.work.id);

    expect(work.answers.map((answer) => answer.verdict)).toStrictEqual(["right"]);
  });

  it("counts one thing missed in a lesson's last question as one, and gives the whole answer back", async () => {
    const { lesson, schoolClass, stepOf } = await setUpLesson([
      { content: drawnSort(randomUUID()), kind: "activity" },
    ]);

    const given = await giveLesson(schoolClass, { lessonId: lesson.id });
    const { work } = await startAs(schoolClass, given);
    const [missed, ...rest] = categorize.fields.items;
    const wrongPlace = categorize.fields.groups.find(({ id }) => id !== missed?.groupId);

    if (!missed || !wrongPlace) {
      throw new Error("Expected two groups to sort into.");
    }

    const pairs = {
      [missed.id]: wrongPlace.id,
      ...Object.fromEntries(rest.map(({ groupId, id }) => [id, groupId])),
    };

    const answer: LessonStepAnswer = { answer: { kind: "assignment", pairs }, kind: "activity" };

    const press = {
      answer,
      attemptId: randomUUID(),
      stepId: stepOf("activity").id,
      workId: work.id,
    };

    const said = await answerAs(schoolClass, press);

    await expect(answerAs(schoolClass, press)).resolves.toStrictEqual(said);

    // Another tab, still on the question, gets everything right. The first answer stands.
    const other = {
      ...press,
      answer: {
        answer: {
          kind: "assignment" as const,
          pairs: Object.fromEntries(
            categorize.fields.items.map(({ groupId, id }) => [id, groupId]),
          ),
        },
        kind: "activity" as const,
      },
      attemptId: randomUUID(),
    };

    const alsoSaid = await answerAs(schoolClass, other);

    // The tablet closes and opens again before the end.
    await expect(startAs(schoolClass, given)).resolves.toMatchObject({
      run: {
        answers: [
          { answer, isCorrect: false, stepId: press.stepId },
          { answer: other.answer, isCorrect: true },
        ],
      },
    });

    await expect(finishAs(schoolClass, given, { workId: work.id })).resolves.toMatchObject({
      finished: { right: rest.length, wrong: 1 },
      status: "finished",
    });

    // Its reply was lost on the way.
    await expect(answerAs(schoolClass, other)).resolves.toStrictEqual(alsoSaid);

    const { answers } = await readWork(schoolClass, work.id);

    expect(
      answers
        .filter(({ round }) => round === 1)
        .map(({ verdict }) => verdict)
        .toSorted(),
    ).toStrictEqual([...rest.map(() => "right"), "wrong"]);
  });

  it("takes no answer after the lesson is done, and gives the same end twice", async () => {
    const { lesson, schoolClass, stepOf } = await setUpLesson();
    const given = await giveLesson(schoolClass, { lessonId: lesson.id });
    const { work } = await startAs(schoolClass, given);
    const press = { answer: WRONG, stepId: stepOf("check").id, workId: work.id };
    const attemptId = randomUUID();

    const [said] = [await answerAs(schoolClass, { ...press, attemptId })];

    const ends = await Promise.all([
      finishAs(schoolClass, given, { workId: work.id }),
      finishAs(schoolClass, given, { workId: work.id }),
    ]);

    expect(ends[0]).toStrictEqual(ends[1]);

    await expect(answerAs(schoolClass, { ...press, answer: RIGHT })).resolves.toStrictEqual({
      status: "runEnded",
    });

    // Its reply was lost on the way, so the tablet sends the same answer again.
    await expect(answerAs(schoolClass, { ...press, attemptId })).resolves.toStrictEqual(said);
  });

  it("never ends because a student says their app can't show its question", async () => {
    const { lesson, schoolClass, stepOf } = await setUpLesson();
    const given = await giveLesson(schoolClass, { lessonId: lesson.id });
    const { work } = await startAs(schoolClass, given);

    await expect(
      finishAs(schoolClass, given, { unplayableStepIds: [stepOf("check").id], workId: work.id }),
    ).resolves.toStrictEqual({ status: "incomplete" });
  });

  it("changes nothing they did once the year is closed", async () => {
    const { lesson, schoolClass, stepOf } = await setUpLesson();
    const given = await giveLesson(schoolClass, { lessonId: lesson.id });
    const { work } = await startAs(schoolClass, given);
    const press = { answer: RIGHT, stepId: stepOf("check").id, workId: work.id };

    await asSchool(schoolClass.schoolId, (client) =>
      client.update(tables.schoolYears).set({ state: "closed" }),
    );

    await expect(answerAs(schoolClass, press)).rejects.toThrow("yearClosed");
    await expect(finishAs(schoolClass, given, { workId: work.id })).rejects.toThrow("yearClosed");
    await expect(readWork(schoolClass, work.id)).resolves.toMatchObject({ answers: [], ...work });
  });

  it("costs nothing to answer a screen that was corrected while they looked at it", async () => {
    const { lesson, schoolClass, stepOf } = await setUpLesson();
    const step = stepOf("check");
    const given = await giveLesson(schoolClass, { lessonId: lesson.id });
    const { work } = await startAs(schoolClass, given);
    await moveKey(step);

    const press = { answer: RIGHT, stepId: step.id, workId: work.id };

    await expect(answerAs(schoolClass, press)).resolves.toMatchObject({
      result: { checked: false, correctAnswer: null, isCorrect: false },
      status: "checked",
    });

    // An option the fix took away.
    await expect(
      answerAs(schoolClass, { ...press, answer: { kind: "check", optionId: "gone" } }),
    ).resolves.toMatchObject({ result: { checked: false }, status: "checked" });

    await expect(readWork(schoolClass, work.id)).resolves.toMatchObject({ answers: [] });

    await expect(finishAs(schoolClass, given, { workId: work.id })).resolves.toMatchObject({
      finished: { waiting: 0 },
      status: "finished",
    });
  });

  it("asks the corrected question of whoever opens it after the fix, and keeps it with their answer", async () => {
    const { lesson, schoolClass, stepOf } = await setUpLesson();
    const step = stepOf("check");
    const given = await giveLesson(schoolClass, { lessonId: lesson.id });
    await moveKey(step);

    const { work } = await startAs(schoolClass, given, {
      now: new Date(Date.now() + 10 * MS_PER_MINUTE),
    });

    await expect(
      answerAs(schoolClass, { answer: RIGHT, stepId: step.id, workId: work.id }),
    ).resolves.toMatchObject({ result: { checked: true, isCorrect: false } });

    await expect(readWork(schoolClass, work.id)).resolves.toMatchObject({
      answers: [{ question: { correctAnswer: "The electron's exact path" } }],
    });
  });

  it("keeps what code can't judge for the teacher, says so, and counts it once they decide", async () => {
    const { lesson, schoolClass, stepOf } = await setUpLesson(["typedAnswer", "check"]);
    const given = await giveLesson(schoolClass, { lessonId: lesson.id });
    const { work } = await startAs(schoolClass, given);
    const text = "it is a fog of maybe";
    const typed = { kind: "typedAnswer", text } as const;
    const stepId = stepOf("typedAnswer").id;

    await expect(
      answerAs(schoolClass, { answer: typed, stepId, workId: work.id }),
    ).resolves.toMatchObject({
      result: { checked: false, isCorrect: false, waitsForTeacher: true },
      status: "checked",
    });

    await answerAs(schoolClass, { answer: RIGHT, stepId: stepOf("check").id, workId: work.id });
    const { run } = await startAs(schoolClass, given);

    expect(run.answers[0]).toMatchObject({
      answer: typed,
      result: { answerText: text, checked: false, waitsForTeacher: true },
    });

    await expect(finishAs(schoolClass, given, { workId: work.id })).resolves.toMatchObject({
      finished: { right: 1, waiting: 1, wrong: 0 },
    });

    const kept = await readWork(schoolClass, work.id);
    const waiting = kept.answers.find((answer) => answer.verdict === "waiting");

    expect(kept.state).toBe("handedIn");
    expect(JSON.stringify(kept)).not.toContain(text);
    expect(openWords(waiting?.words ?? "")).toStrictEqual([text]);

    await asSchool(schoolClass.schoolId, (client) =>
      decideAnswer({
        answerId: waiting?.id ?? "",
        db: client,
        markedById: randomUUID(),
        points: null,
        verdict: "right",
      }),
    );

    await expect(readWork(schoolClass, work.id)).resolves.toMatchObject({ state: "finished" });

    await expect(
      asSchool(schoolClass.schoolId, (client) =>
        readSkillLevels({
          db: client,
          now: new Date(),
          personIds: schoolClass.enrollments.map(({ personId }) => personId),
          school: { timeZone: SCHOOL_ZONE },
          teaches: true,
        }),
      ),
    ).resolves.toMatchObject([{ level: "knows", right: 2 }]);
  });

  it("comes back days later to the furthest screen, with nothing they wrote left open to read", async () => {
    const { lesson, rows, schoolClass } = await setUpLesson([
      "explanation",
      "workedExample",
      "check",
    ]);

    const given = await giveLesson(schoolClass, { lessonId: lesson.id });
    const { work } = await startAs(schoolClass, given);
    const screens = await loadGivenRows(given);
    const [first, second] = rows;

    const move = (stepId: string) =>
      asSchool(schoolClass.schoolId, (client) =>
        saveLessonPlace({
          db: client,
          given,
          place: lessonPlace(stepId),
          rows: screens,
          workId: work.id,
        }),
      );

    await expect(move(second?.id ?? "")).resolves.toStrictEqual({ status: "updated" });
    await expect(move(first?.id ?? "")).resolves.toStrictEqual({ status: "ignored" });
    await expect(move(randomUUID())).resolves.toStrictEqual({ status: "ignored" });

    const { run } = await startAs(schoolClass, given, {
      now: new Date(Date.now() + 3 * MS_PER_DAY),
    });

    expect(run.place).toMatchObject({ stepId: second?.id });

    const { place } = await readWork(schoolClass, work.id);

    expect(JSON.stringify(place)).not.toContain(second?.id);
  });

  it("keeps a talk nobody scores, done once it's given and never asked of whoever can't talk", async () => {
    const { lesson, schoolClass, stepOf } = await setUpLesson([
      "check",
      {
        content: {
          check: { explanation: "Clear and kind.", kind: "explore" },
          fields: { sample: "Could you help me?", situation: "You need help." },
          practice: { bridge: { text: "Say it.", title: "Your turn" }, hints: [{ text: "Ask." }] },
          prompt: "Ask for help out loud.",
          template: "speak",
        },
        kind: "activity",
      },
    ]);

    const given = await giveLesson(schoolClass, { lessonId: lesson.id });
    const { lesson: shown } = await loadGiven(given);

    expect(shown.steps.map((step) => step.kind)).toStrictEqual(["check", "activity"]);

    const { work } = await startAs(schoolClass, given);
    await answerAs(schoolClass, { answer: RIGHT, stepId: stepOf("check").id, workId: work.id });

    const talked = await answerAs(schoolClass, {
      answer: { kind: "said" },
      stepId: stepOf("activity").id,
      workId: work.id,
    });

    expect(talked).toMatchObject({
      result: { checked: false, readings: { kind: "speak" } },
      status: "checked",
    });

    const { run } = await startAs(schoolClass, given);

    expect(run.answers).toMatchObject([
      {},
      { answer: { kind: "said" }, result: { checked: false } },
    ]);

    await expect(finishAs(schoolClass, given, { workId: work.id })).resolves.toMatchObject({
      finished: { right: 1, waiting: 0, wrong: 0 },
      status: "finished",
    });

    const again = await giveLesson(schoolClass, { lessonId: lesson.id });
    const other = await startAs(schoolClass, again);

    await answerAs(schoolClass, {
      answer: RIGHT,
      stepId: stepOf("check").id,
      workId: other.work.id,
    });

    await expect(finishAs(schoolClass, again, { workId: other.work.id })).resolves.toMatchObject({
      status: "finished",
    });
  });

  it("never opens a lesson that isn't written", async () => {
    const { id } = await libraryLessonFixture({ contentStatus: "pending" });

    await expect(loadGiven({ lessonId: id, version: 1 })).rejects.toThrow(
      /Expected the given lesson/u,
    );
  });
});
