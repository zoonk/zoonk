import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { transcribeMaterial } from "@zoonk/ai/tasks/material/transcribe-material";
import { type FileTopics, findFileTopics } from "@zoonk/ai/tasks/schools/find-file-topics";
import { matchFileLessons } from "@zoonk/ai/tasks/schools/match-file-lessons";
import { db, eq, tables } from "@zoonk/db";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadLessonDocuments } from "../../library/lessons/_utils/lesson-sources";
import { makeMathTeacher } from "../_test-utils/math-teacher";
import { changeSchool } from "../access/run-school-capability";
import { giveWork } from "../work/give-work";
import { getLibraryHome } from "./get-library";
import { readTeacherFile } from "./teacher-file";
import { writeOwnLessons } from "./write-file-lessons";

vi.mock("@zoonk/ai/tasks/schools/find-file-topics", () => ({ findFileTopics: vi.fn() }));
vi.mock("@zoonk/ai/tasks/schools/match-file-lessons", () => ({ matchFileLessons: vi.fn() }));
vi.mock("@zoonk/ai/tasks/material/transcribe-material", () => ({ transcribeMaterial: vi.fn() }));

const SCAN = new URL("../../library/sources/_test-fixtures/other-scan.pdf", import.meta.url);

const NOTES = `Our walk to the creek.

The water is fast on the outside of the bend, and it cuts the bank there. Inside the bend it is slow and drops sand.`;

/** Digits would read as a phone, which no shared lesson may have. */
const newWord = () => randomUUID().replaceAll(/[\d-]/gu, "");

const QUOTE = "fast on the outside of the bend";
const TOPIC = { canDo: "Say where a creek cuts its bank.", title: "How a creek cuts its bank" };

type Topic = FileTopics["topics"][number];

const GENERAL: Topic = {
  ...TOPIC,
  item: null,
  name: "River erosion",
  onlyHere: null,
  quote: QUOTE,
};
/** Nothing but this walk has it. */
const PRIVATE: Topic = { ...GENERAL, onlyHere: "Our walk to the creek" };

const answer = <Data>(data: Data) => ({
  data,
  provenance: {} as never,
  systemPrompt: "",
  usage: {} as never,
  userPrompt: "",
});

function answerWith(topics: Topic[]) {
  vi.mocked(findFileTopics)
    .mockReset()
    .mockResolvedValue(answer({ title: "Our walk to the creek", topics }));
}

/** Says the first topic is taught by these lessons, by their place among the ones it was shown. */
function matchWith(lessons: number[], isGeneral = true) {
  vi.mocked(matchFileLessons)
    .mockReset()
    .mockImplementation(async ({ topics }) =>
      answer({
        topics: topics.map((_, index) => ({
          isGeneral,
          lessons: index === 0 ? lessons : [],
          topic: index + 1,
        })),
      }),
    );
}

const file = { bytes: new TextEncoder().encode(NOTES), contentType: "text/plain" };

async function read(classSubjectId: string) {
  const found = await readTeacherFile({ classSubjectId, file, gradeKey: "6" });

  if (found.status !== "ready") {
    throw new Error(`Expected the file to be read, not ${found.status}`);
  }

  return found.data;
}

/** Brings the file and asks for the first topic in it. */
async function write(classSubjectId: string, topic: Topic = PRIVATE, mayUse = true) {
  answerWith([topic]);
  const { sealed, text } = await read(classSubjectId);
  return writeOwnLessons({ mayUse, picked: [0], sealed, text });
}

const listAsked = ({ school }: Pick<Awaited<ReturnType<typeof makeMathTeacher>>, "school">) =>
  school.within((client) => client.query.ownLessons.findMany());

/** Everyone's lesson for this class's age, ready to open. */
async function makeSharedLesson(title: string): Promise<string> {
  const lesson = await libraryLessonFixture({
    canDo: `${title}, step by step`,
    contentStatus: "completed",
    language: "en",
    stage: "youngTeens",
    title,
  });

  await libraryStepFixture({ lessonId: lesson.id });
  return lesson.id;
}

describe("a lesson from a teacher's own file", () => {
  beforeEach(() => {
    matchWith([]);
    vi.useFakeTimers({ now: new Date("2026-09-14T11:00:00Z"), toFake: ["Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("offers only what the file says, on the class's own items, and keeps nothing", async () => {
    const { classSubjectId, items } = await makeMathTeacher();

    answerWith([
      { ...GENERAL, item: 2 },
      { ...GENERAL, quote: "sand is quartz", title: "What sand is made of" },
      // No words at all, and words that are only part of the file's.
      { ...GENERAL, quote: "...", title: "The rings of Saturn" },
      { ...GENERAL, quote: "end", title: "How a river ends" },
      { ...GENERAL, item: 90, quote: "drops sand", title: "Where sand stays" },
    ]);

    const before = await db.$count(
      tables.sources,
      eq(tables.sources.title, "Our walk to the creek"),
    );

    const found = await readTeacherFile({ classSubjectId, file, gradeKey: "6" });

    expect(found).toMatchObject({
      data: {
        text: NOTES,
        topics: [
          { ...TOPIC, item: { id: items.second } },
          { item: null, title: "Where sand stays" },
        ],
      },
      status: "ready",
    });

    await expect(
      db.$count(tables.sources, eq(tables.sources.title, "Our walk to the creek")),
    ).resolves.toBe(before);
  });

  it("reads every page of a scan", async () => {
    const { classSubjectId } = await makeMathTeacher();
    answerWith([GENERAL]);

    vi.mocked(transcribeMaterial).mockResolvedValue(answer({ missingWriting: false, text: NOTES }));

    const found = await readTeacherFile({
      classSubjectId,
      file: { bytes: new Uint8Array(await readFile(SCAN)), contentType: "application/pdf" },
      gradeKey: "6",
    });

    expect(found).toMatchObject({ data: { topics: [{ title: TOPIC.title }] }, status: "ready" });
    expect(vi.mocked(transcribeMaterial).mock.calls.length).toBeGreaterThan(1);
  });

  it("refuses a file with no words and a class that isn't theirs, before any model is asked", async () => {
    const { classSubjectId } = await makeMathTeacher();
    answerWith([]);

    await expect(
      readTeacherFile({
        classSubjectId,
        file: { bytes: new TextEncoder().encode(" \n "), contentType: "text/plain" },
        gradeKey: "6",
      }),
    ).resolves.toStrictEqual({ reason: "noWords", status: "refused" });

    await expect(
      readTeacherFile({ classSubjectId: randomUUID(), file, gradeKey: "6" }),
    ).resolves.toStrictEqual({ status: "notFound" });

    expect(findFileTopics).not.toHaveBeenCalled();
  });

  it("is asked for once, written from the file, and only its school can give it", async () => {
    const { classSubjectId, items, school } = await makeMathTeacher();
    const topic = { ...PRIVATE, item: 2 };

    await expect(write(classSubjectId, topic)).resolves.toStrictEqual({
      data: { asked: 1 },
      status: "ready",
    });

    await expect(write(classSubjectId, topic)).resolves.toStrictEqual({
      data: { asked: 1 },
      status: "ready",
    });

    const [due, own] = await Promise.all([
      school.within((client) =>
        client.query.schoolDues.findMany({ where: { kind: "writeOwnLesson" } }),
      ),
      listAsked({ school }),
    ]);

    const lessonId = own[0]?.id ?? "";

    expect(due.map(({ rowId }) => rowId)).toStrictEqual([lessonId]);
    expect(own).toMatchObject([{ isShared: false, itemId: items.second, subjectKey: "math" }]);

    await expect(db.query.lessons.findFirst({ where: { id: lessonId } })).resolves.toMatchObject({
      organizationId: school.schoolId,
      ownerId: null,
      visibility: "private",
    });

    const { material } = await loadLessonDocuments({
      chapterId: null,
      courseId: null,
      lessonId,
      query: "creek bank",
    });

    expect(material.map(({ text }) => text).join("\n")).toContain("cuts the bank there");

    await expect(getLibraryHome({ schoolId: school.schoolId })).resolves.toMatchObject({
      data: { own: [{ isShared: false, lessonId }] },
    });
  });

  it("is private only for words the file really has, and only once they may use it", async () => {
    const { classSubjectId, school } = await makeMathTeacher();

    // The model's easy way out: a reason the file doesn't have, and one that says nothing.
    for (const onlyHere of ["the rules of our own river game", "the creek"]) {
      answerWith([{ ...PRIVATE, onlyHere }]);

      // oxlint-disable-next-line no-await-in-loop -- Each answer is read before the next.
      await expect(read(classSubjectId)).resolves.toMatchObject({ topics: [{ is: "shared" }] });
    }

    await expect(write(classSubjectId, PRIVATE, false)).resolves.toStrictEqual({
      status: "notFound",
    });

    await expect(listAsked({ school })).resolves.toStrictEqual([]);
  });

  it("opens a lesson we have instead of writing one, when somebody judged that it teaches the topic", async () => {
    const { classSubjectId, school } = await makeMathTeacher();
    const word = `Meander${newWord()}`;
    const [taught, alike] = [await makeSharedLesson(word), await makeSharedLesson(`${word} maps`)];

    answerWith([{ ...GENERAL, name: word }]);

    vi.mocked(matchFileLessons).mockImplementation(async ({ lessons }) =>
      answer({
        topics: [
          {
            isGeneral: true,
            lessons: [lessons.findIndex((one) => one.startsWith(`${word}.`)) + 1],
            topic: 1,
          },
        ],
      }),
    );

    const { sealed, text, topics } = await read(classSubjectId);

    expect(topics).toMatchObject([{ is: "ready", lessons: [{ id: taught, title: word }] }]);
    expect(JSON.stringify(topics)).not.toContain(alike);

    // Nothing to write, so nobody pays for anything.
    await expect(
      writeOwnLessons({ mayUse: true, picked: [0], sealed, text }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(listAsked({ school })).resolves.toStrictEqual([]);

    const given = await changeSchool(giveWork, {
      classSubjectId,
      dueOn: null,
      enrollmentIds: [],
      work: { kind: "lesson", lessonId: taught },
    });

    expect(given.status).toBe("ready");
  });

  it("asks for everyone's lessons of an official item nobody wrote", async () => {
    const { classSubjectId, items, school } = await makeMathTeacher();
    await write(classSubjectId, { ...GENERAL, item: 2 }, false);

    await expect(listAsked({ school })).resolves.toMatchObject([
      {
        isShared: true,
        itemId: items.second,
        language: "en",
        lessonId: null,
        stage: "youngTeens",
        title: "River erosion",
      },
    ]);
  });

  it("gives two schools the same shared lesson, with nothing of either file in it", async () => {
    const name = `Erosion ${newWord()}`;

    const topic = {
      ...GENERAL,
      canDo: "Say what Zorvanel saw.",
      name,
      title: "Zorvanel at the creek",
    };

    const first = await makeMathTeacher();
    await write(first.classSubjectId, topic, false);
    const [mine] = await listAsked(first);

    const second = await makeMathTeacher();
    await write(second.classSubjectId, topic, false);
    const [theirs] = await listAsked(second);

    expect(mine?.lessonId).toBeTruthy();
    expect(theirs?.lessonId).toBe(mine?.lessonId);

    const lesson = await db.query.lessons.findFirst({
      where: { id: mine?.lessonId ?? "" },
      with: { skills: { with: { skill: true } }, sources: true },
    });

    expect(lesson).toMatchObject({
      organizationId: null,
      ownerId: null,
      sources: [],
      title: name,
      visibility: "public",
    });

    const shared = JSON.stringify([lesson, mine, theirs]);

    expect(shared).not.toContain("Zorvanel");
    expect(shared).not.toContain("creek");
  });

  it("keeps at the school what the judge says no textbook has, and what it said nothing of", async () => {
    const { classSubjectId } = await makeMathTeacher();
    answerWith([GENERAL]);
    matchWith([], false);

    await expect(read(classSubjectId)).resolves.toMatchObject({ topics: [{ is: "own" }] });

    vi.mocked(matchFileLessons).mockResolvedValue(answer({ topics: [] }));

    await expect(read(classSubjectId)).resolves.toMatchObject({ topics: [{ is: "own" }] });
  });

  it("keeps a topic named after somebody of the school at the school", async () => {
    const { classSubjectId } = await makeMathTeacher();
    answerWith([{ ...GENERAL, name: "How Ava measures" }]);

    await expect(read(classSubjectId)).resolves.toMatchObject({ topics: [{ is: "own" }] });
  });

  it("takes only topics we sealed", async () => {
    const { classSubjectId } = await makeMathTeacher();
    answerWith([GENERAL]);
    const { sealed, text } = await read(classSubjectId);

    await expect(
      writeOwnLessons({ mayUse: true, picked: [0], sealed: `${sealed.slice(0, -4)}AAAA`, text }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });

  it("is asked for only so often in a day, and never counted for asking again", async () => {
    const { classSubjectId } = await makeMathTeacher();
    const ask = (title: string) => write(classSubjectId, { ...PRIVATE, title });
    const statuses: string[] = [];

    for (const title of ["One", "One", "Two", "Three", "Four"]) {
      // oxlint-disable-next-line no-await-in-loop -- The day's count is taken in this order.
      const { status } = await ask(title);
      statuses.push(status);
    }

    expect(new Set(statuses)).toStrictEqual(new Set(["ready"]));
    await expect(ask("Five")).resolves.toStrictEqual({ reason: "tooMany", status: "refused" });
  });

  it("doesn't let another school give it", async () => {
    const mine = await makeMathTeacher();
    await write(mine.classSubjectId);
    const [own] = await listAsked(mine);
    const lessonId = own?.id ?? "";

    await db
      .update(tables.lessons)
      .set({ contentStatus: "completed" })
      .where(eq(tables.lessons.id, lessonId));

    await libraryStepFixture({ lessonId });

    const give = (classSubjectId: string) =>
      changeSchool(giveWork, {
        classSubjectId,
        dueOn: null,
        enrollmentIds: [],
        work: { kind: "lesson", lessonId },
      });

    const mineAnswer = await give(mine.classSubjectId);
    const theirs = await makeMathTeacher();

    expect(mineAnswer.status).toBe("ready");
    await expect(give(theirs.classSubjectId)).resolves.toMatchObject({ reason: "notThere" });
  });
});
