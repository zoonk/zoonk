import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { transcribeMaterial } from "@zoonk/ai/tasks/material/transcribe-material";
import { findFileTopics } from "@zoonk/ai/tasks/schools/find-file-topics";
import { db, eq, tables } from "@zoonk/db";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadLessonDocuments } from "../../library/lessons/_utils/lesson-sources";
import { makeMathTeacher } from "../_test-utils/math-teacher";
import { changeSchool } from "../access/run-school-capability";
import { giveWork } from "../work/give-work";
import { getLibraryHome } from "./get-library";
import { readTeacherFile, writeOwnLessons } from "./teacher-file";

vi.mock("@zoonk/ai/tasks/schools/find-file-topics", () => ({ findFileTopics: vi.fn() }));
vi.mock("@zoonk/ai/tasks/material/transcribe-material", () => ({ transcribeMaterial: vi.fn() }));

const SCAN = new URL("../../library/sources/_test-fixtures/other-scan.pdf", import.meta.url);

const NOTES = `Our walk to the creek.

The water is fast on the outside of the bend, and it cuts the bank there. Inside the bend it is slow and drops sand.`;

const TOPIC = { canDo: "Say where a creek cuts its bank.", title: "How a creek cuts its bank" };

function answerWith(
  topics: { canDo: string; item: number | null; quote: string; title: string }[],
) {
  vi.mocked(findFileTopics)
    .mockReset()
    .mockResolvedValue({
      data: { title: "Our walk to the creek", topics },
      provenance: {} as never,
      systemPrompt: "",
      usage: {} as never,
      userPrompt: "",
    });
}

const file = { bytes: new TextEncoder().encode(NOTES), contentType: "text/plain" };

async function write(classSubjectId: string, itemId: string | null) {
  const answer = await writeOwnLessons({
    classSubjectId,
    gradeKey: "6",
    mayUse: true,
    text: NOTES,
    title: "Our walk to the creek",
    topics: [{ ...TOPIC, itemId }],
  });

  return answer.status === "ready" ? (answer.data.lessonIds[0] ?? "") : answer.status;
}

describe("a lesson from a teacher's own file", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-09-14T11:00:00Z"), toFake: ["Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("offers only what the file says, on the class's own items, and keeps nothing", async () => {
    const { classSubjectId, items } = await makeMathTeacher();

    answerWith([
      { ...TOPIC, item: 2, quote: "fast on the outside of the bend" },
      { canDo: "", item: null, quote: "sand is quartz", title: "What sand is made of" },
      // No words at all, and words that are only part of the file's.
      { canDo: "", item: null, quote: "...", title: "The rings of Saturn" },
      { canDo: "", item: null, quote: "end", title: "How a river ends" },
      { canDo: "", item: 90, quote: "drops sand", title: "Where sand stays" },
    ]);

    const before = await db.$count(
      tables.sources,
      eq(tables.sources.title, "Our walk to the creek"),
    );

    const answer = await readTeacherFile({ classSubjectId, file, gradeKey: "6" });

    expect(answer).toMatchObject({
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
    answerWith([{ ...TOPIC, item: null, quote: "fast on the outside of the bend" }]);

    vi.mocked(transcribeMaterial).mockResolvedValue({
      data: { missingWriting: false, text: NOTES },
      provenance: {} as never,
      systemPrompt: "",
      usage: {} as never,
      userPrompt: "",
    });

    const answer = await readTeacherFile({
      classSubjectId,
      file: { bytes: new Uint8Array(await readFile(SCAN)), contentType: "application/pdf" },
      gradeKey: "6",
    });

    expect(answer).toMatchObject({ data: { topics: [{ title: TOPIC.title }] }, status: "ready" });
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
    const lessonId = await write(classSubjectId, items.second);

    await expect(write(classSubjectId, items.second)).resolves.toBe(lessonId);

    const [due, own] = await Promise.all([
      school.within((client) =>
        client.query.schoolDues.findMany({ where: { kind: "writeOwnLesson" } }),
      ),
      school.within((client) => client.query.ownLessons.findMany()),
    ]);

    expect(due.map(({ rowId }) => rowId)).toStrictEqual([lessonId]);
    expect(own).toMatchObject([{ id: lessonId, itemId: items.second, subjectKey: "math" }]);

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
      data: { own: [{ id: lessonId }] },
    });
  });

  it("is asked for only so often in a day, however the class is written and never for asking again", async () => {
    const { classSubjectId } = await makeMathTeacher();

    const ask = (title: string, id = classSubjectId) =>
      writeOwnLessons({
        classSubjectId: id,
        gradeKey: "6",
        mayUse: true,
        text: NOTES,
        title: "Our walk to the creek",
        topics: [{ canDo: "", itemId: null, title }],
      });

    const statuses: string[] = [];

    for (const title of ["One", "One", "Two", "Three", "Four"]) {
      // oxlint-disable-next-line no-await-in-loop -- The day's count is taken in this order.
      const { status } = await ask(title);
      statuses.push(status);
    }

    expect(new Set(statuses)).toStrictEqual(new Set(["ready"]));

    await expect(ask("Five", classSubjectId.toUpperCase())).resolves.toStrictEqual({
      reason: "tooMany",
      status: "refused",
    });
  });

  it("doesn't let another school give it", async () => {
    const mine = await makeMathTeacher();
    const lessonId = await write(mine.classSubjectId, null);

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
