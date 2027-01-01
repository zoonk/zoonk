import { randomUUID } from "node:crypto";
import { type AiExit, watchAiExits } from "@zoonk/ai/ai-lock";
import { count, foundRow, tables } from "@zoonk/db";
import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { beforeAll, describe, expect, it } from "vitest";
import { addSchoolSession } from "../_test-utils/school-session";
import { setSettings } from "../_test-utils/set-settings";
import { asSomeone } from "../_test-utils/sign-in";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { workInSchool } from "../access/work-in-school";
import { askForPerson } from "../safety/asks";
import { seededEnrollmentId, seededId, seededPersonId, seededSubjectId } from "../seed/seeded-ids";
import { writeSchool } from "../seed/write-school";
import { SCHOOL_SESSION_HEADER } from "../sessions/school-session-token";
import { getMyDay } from "../student/get-my-day";
import { getMySubjects } from "../student/get-my-subjects";
import { answerScreen } from "../work/_test-utils/answer-screen";
import { answerQuestions } from "../work/answer-questions";
import { FIRST_VERSION } from "../work/assignment-content";
import { loadGivenLesson, toLessonContent } from "../work/given-lesson";
import { handIn } from "../work/hand-in";
import { makeVersion } from "../work/make-version";
import { startLesson } from "../work/play-lesson";
import { answerPractice, finishPractice, seePractice, startPractice } from "../work/practice";
import { copyBankQuestions } from "../work/practice-questions";
import { checkStudentAnswer, finishStudentLesson, getStudentLesson } from "../work/student-lesson";
import { toJson } from "../work/to-json";
import { explainGivenAnswer } from "./help-with-answer";
import { AI_CONSENT } from "./may-use-ai";

const STUDENTS = 30;
const WORDS = "it goes up because the sun drinks it";
const KEY = randomUUID();
const CLASS = { name: "6A", subject: "math" };

const students = Array.from(
  { length: STUDENTS },
  (_, index) => [`Student${index + 1}`, "Marsh"] as const,
);

const schoolId = seededId(KEY, "school");
const classSubjectId = seededSubjectId(KEY, CLASS);
const classId = seededId(KEY, "class", CLASS.name);
const inSchool = <T>(run: Parameters<typeof workInSchool<T>>[1]) => workInSchool(schoolId, run);

type Day = { file: string; lesson: string; practice: string; test: string; writing: string };

let day: Day;
let lessonId: string;

function ask(questions: Parameters<typeof makeVersion>[0]["questions"]) {
  const version = makeVersion({ assignmentId: randomUUID(), letter: FIRST_VERSION, questions });
  return toJson({ questions, versions: { [FIRST_VERSION]: version } });
}

/** A class of thirty with everything a teacher can give on one day. */
async function giveTheDay(): Promise<void> {
  await writeSchool({
    classes: [{ grade: "6", name: CLASS.name, students, subjects: [CLASS.subject] }],
    confirmed: true,
    key: KEY,
    name: "Riverbend School",
    place: "US-OR",
    staff: [
      { name: ["Dana", "Cole"], role: "principal" },
      { name: ["Ines", "Duarte"], role: "counselor" },
    ],
    timeZone: "America/Los_Angeles",
    year: 2026,
  });

  const [{ lesson }, skill] = await Promise.all([
    playableLessonFixture({
      lesson: { stage: "youngTeens" },
      steps: [
        "explanation",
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
    skillFixture(),
  ]);

  lessonId = lesson.id;

  const typed = {
    acceptedAnswers: ["evaporation"],
    context: null,
    keyPoints: ["names evaporation"],
    question: "What turns a puddle into vapor?",
    sampleAnswer: "Evaporation",
  };

  const [choice, written] = await Promise.all([
    itemFixture({ skillId: skill.id, stage: "youngTeens" }),
    itemFixture({ content: typed, format: "typed", skillId: skill.id, stage: "youngTeens" }),
  ]);

  const [given, copied] = await Promise.all([
    loadGivenLesson({ lessonId, version: 1 }),
    copyBankQuestions([choice.id]),
  ]);

  const [copy] = copied.map(({ question }) => question);

  if (!given || copy?.format !== "multipleChoice") {
    throw new Error("Expected the day's work to be there.");
  }

  // As written, so the second answer is a wrong one on every run.
  const choiceQuestion = { ...copy, content: { ...copy.content, fixedOrder: true } };

  const typedQuestion = {
    ...choiceQuestion,
    content: { ...typed, image: null, visual: null },
    format: "typed" as const,
    id: randomUUID(),
    itemId: written.id,
  };

  const contents = {
    file: toJson({ accepts: ["text"], prompt: "What happened to your plants?" }),
    lesson: toJson(toLessonContent(given)),
    practice: ask([choiceQuestion, typedQuestion]),
    test: ask([choiceQuestion, typedQuestion]),
    writing: toJson({ language: "en", prompt: "Your street, in 150 words", rubric: [] }),
  };

  const ids = {
    file: randomUUID(),
    lesson: randomUUID(),
    practice: randomUUID(),
    test: randomUUID(),
    writing: randomUUID(),
  };

  await inSchool(({ db: client }) =>
    client
      .insert(tables.assignments)
      .values(
        (["file", "lesson", "practice", "test", "writing"] as const).map((kind) => ({
          classId,
          classSubjectId,
          content: contents[kind],
          givenById: seededPersonId(KEY, ["Dana", "Cole"]),
          id: ids[kind],
          kind,
          title: kind,
          ...(kind === "lesson" && { lessonId, lessonVersion: 1 }),
        })),
      ),
  );

  day = ids;
}

/** One screen in so many each, so thirty students answer every kind several times over. */
const SHARE = 6;

async function playLesson(index: number): Promise<void> {
  const seen = await getStudentLesson({ assignmentId: day.lesson });

  const started = await changeSchool(startLesson, {
    assignmentId: day.lesson,
    lessonId,
    version: 1,
  });

  if (seen.status !== "ready" || started.status !== "ready") {
    throw new Error("Expected the lesson to start.");
  }

  const { lesson } = seen.data;
  const workId = started.data.run.runId;
  const own = await loadGivenLesson({ lessonId, version: 1 });

  const steps = (own?.steps ?? []).filter(
    ({ kind }, place) => kind === "typedAnswer" || (place + index) % SHARE === 0,
  );

  for (const step of steps) {
    const { right, wrong } = answerScreen(step);
    const words = { kind: "typedAnswer" as const, text: WORDS };

    for (const answer of step.kind === "typedAnswer" ? [words] : [wrong, right]) {
      if (answer) {
        // oxlint-disable-next-line no-await-in-loop -- One after the other, as a student answers.
        await checkStudentAnswer({
          answer,
          attemptId: randomUUID(),
          durationMs: 6000,
          stepId: step.id,
          workId,
        });
      }
    }

    // oxlint-disable-next-line no-await-in-loop -- As above.
    await explainGivenAnswer({ stepId: step.id, workId });
  }

  await finishStudentLesson({ classSubjectId, courseId: null, lessonId, version: 1, workId });

  expect(lesson.steps.length).toBeGreaterThan(10);
}

async function doPractice(): Promise<void> {
  const seen = await askSchool(seePractice, { assignmentId: day.practice });
  const started = await changeSchool(startPractice, { assignmentId: day.practice });

  if (seen.status !== "ready" || started.status !== "ready") {
    throw new Error("Expected the practice to start.");
  }

  const { workId } = started.data;

  for (const question of seen.data?.questions ?? []) {
    // oxlint-disable-next-line no-await-in-loop -- One after the other, as a student answers.
    await changeSchool(answerPractice, {
      answer: question.format === "typed" ? { text: WORDS } : { selectedIndex: 1 },
      durationMs: 5000,
      questionId: question.questionId,
      submissionId: randomUUID(),
      workId,
    });
  }

  await changeSchool(finishPractice, { workId });
}

/** Everything one student does from eight to three. */
async function liveTheDay(index: number): Promise<string> {
  await getMyDay();
  await getMySubjects();
  await playLesson(index);
  await doPractice();
  await changeSchool(handIn, { assignmentId: day.file, over: [""], text: WORDS });
  const wrote = await changeSchool(handIn, { assignmentId: day.writing, over: [""], text: WORDS });

  if (index === 0) {
    await changeSchool(askForPerson, { personId: seededPersonId(KEY, students[0] ?? ["", ""]) });
  }

  return wrote.status;
}

async function takeTheTest(): Promise<void> {
  const works = await inSchool(({ db: client }) =>
    client
      .insert(tables.works)
      .values(
        students.map((name) => ({
          assignmentId: day.test,
          classId,
          enrollmentId: seededEnrollmentId(KEY, name),
          personId: seededPersonId(KEY, name),
          variant: "A",
        })),
      )
      .returning(),
  );

  await inSchool(async ({ db: client, school }) => {
    const { content } = foundRow(
      await client.query.assignments.findFirst({ where: { id: day.test } }),
    );

    const { questions } = content as { questions: { format: string; id: string }[] };

    await answerQuestions({
      answers: (works ?? []).flatMap((work) =>
        questions.map(({ format, id }) => ({
          answer: format === "typed" ? { text: WORDS } : { selectedIndex: 1 },
          answeredAt: new Date(),
          questionId: id,
          submissionId: randomUUID(),
          via: "screen" as const,
          work,
        })),
      ),
      assignmentId: day.test,
      db: client,
      timeZone: school.timeZone,
    });
  });
}

async function liveAs(index: number): Promise<string> {
  const personId = seededPersonId(KEY, students[index] ?? ["", ""]);
  const token = await addSchoolSession({ personId, schoolId });
  const request = new Headers({ [SCHOOL_SESSION_HEADER]: token });
  return asSomeone({ account: null, request, sessionId: null }, () => liveTheDay(index));
}

async function countExits(run: () => Promise<unknown>): Promise<AiExit[]> {
  const exits: AiExit[] = [];
  const stop = watchAiExits((exit) => exits.push(exit));
  await run();
  stop();
  return exits;
}

describe("a school day with AI off", () => {
  beforeAll(giveTheDay);

  it("sends nothing about any of thirty students, whatever they write, miss or hand in", async () => {
    const exits = await countExits(async () => {
      const wrote = await Promise.all(students.map((_, index) => liveAs(index)));

      expect(new Set(wrote)).toStrictEqual(new Set(["ready"]));

      await takeTheTest();
    });

    expect(exits).toStrictEqual([]);

    const answers = await inSchool(({ db: client }) =>
      client
        .select({ total: count(), verdict: tables.workAnswers.verdict })
        .from(tables.workAnswers)
        .groupBy(tables.workAnswers.verdict),
    );

    // It was a real day: every student answered, missed and left words for the teacher.
    const total = (verdict: string) => answers?.find((row) => row.verdict === verdict)?.total ?? 0;

    expect(total("wrong")).toBeGreaterThan(STUDENTS * 2);
    expect(total("waiting")).toBeGreaterThanOrEqual(STUDENTS * 3);
  }, 170_000);

  it("sends nothing about the one child whose family said no, while the rest have it on", async () => {
    const [name = ["", ""] as const] = students;
    const personId = seededPersonId(KEY, name);

    await setSettings(schoolId, { ai: { "6": "on" } });

    await inSchool(async ({ db: client }) => {
      await client.delete(tables.works);

      await client
        .insert(tables.schoolConsents)
        .values({
          answer: false,
          answeredAt: new Date(),
          answeredBy: "Their mother",
          personId,
          proof: {},
          purpose: AI_CONSENT,
        });
    });

    await expect(countExits(() => liveAs(0))).resolves.toStrictEqual([]);

    // The control: a classmate's own words do reach the way out, where tests stop them.
    const control = await countExits(() => liveAs(1));

    expect(new Set(control)).toStrictEqual(new Set(["gateway"]));
  }, 180_000);
});
