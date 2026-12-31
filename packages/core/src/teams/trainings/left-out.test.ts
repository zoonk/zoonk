import { randomUUID } from "node:crypto";
import { askAboutCourse } from "@zoonk/ai/tasks/teams/ask-about-course";
import { placeDocumentPoints } from "@zoonk/ai/tasks/teams/place-document-points";
import { readDocumentPoints } from "@zoonk/ai/tasks/teams/read-document-points";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { taskResult } from "@zoonk/testing/task-result";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { endContracts } from "../../_test-utils/contract-fixture";
import { getLessonGenerationState } from "../../library/generation/lesson-generation-state";
import { loadLessonDocuments } from "../../library/lessons/_utils/lesson-sources";
import { loadLessonLawsInput } from "../../library/lessons/lesson-laws";
import { askLoosely } from "../_test-utils/ask-loosely";
import { endWork } from "../_test-utils/end-work";
import { startPaying } from "../_test-utils/paying-team";
import { type Persona, type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { type TeamsCapability } from "../access/define-teams-capability";
import { listOwedCourses, openChangedCourses } from "../documents/changed-document";
import { linkPickedDocuments } from "../documents/link-picked-documents";
import { openWork, takeLook } from "../writing/course-work";
import { answerCourseQuestion } from "./answer-question";
import { changeBrief, readBrief, toBrief } from "./brief";
import { approveTraining, markLessonRead } from "./change-training";
import { checkCourse } from "./check-course";
import { giveRulesToLessons } from "./points/give-rules";
import { endCheck, listPointsToPlace, placePoints } from "./points/place-points";
import { listPointBatches } from "./points/point-pages";
import { askQuestions, findPointCourse, readPointBatch, savePoints } from "./points/read-points";
import { seeTraining } from "./see-training";
import { writeCourseTest } from "./set-course-test";
import { settlePoints } from "./settle-points";
import { startCourse } from "./start-course";
import { readTeamLessonBrief } from "./team-lesson-brief";
import { listCourseRules } from "./training-need";
import { findGivingProblem } from "./whats-left";
import { writeWhatFailed } from "./write-again";
import { addPoints, changeInWords, countLessonsToAdd } from "./write-points";

const RULES = Array.from(
  { length: 20 },
  (_, index) => `Rule ${index + 1}: wait ${index + 40} days.`,
);

const REMOVED = [RULES[3], RULES[11], RULES[19]];
const PAY = "The pay table: grade 7 earns 91,400 a year.";

const run = { workflowRunId: "test" };

function mockReading(): void {
  vi.mocked(readDocumentPoints).mockImplementation(
    async ({ pages }) =>
      taskResult({
        points: pages.flatMap(({ text }, page) =>
          RULES.filter((rule) => text.includes(rule)).map((words) => ({
            isAboutNeed: words !== RULES[19],
            page,
            words,
          })),
        ),
      }) as unknown as Awaited<ReturnType<typeof readDocumentPoints>>,
  );

  vi.mocked(placeDocumentPoints).mockImplementation(
    async ({ lessons, rules }) =>
      taskResult({
        points: rules.map((words) => {
          const lesson = lessons.findIndex(({ text }) => text.includes(words));

          return lesson === -1
            ? { lesson: null, state: "missing", why: null }
            : { lesson, state: "taught", words };
        }),
      }) as unknown as Awaited<ReturnType<typeof placeDocumentPoints>>,
  );

  vi.mocked(askAboutCourse).mockResolvedValue(
    taskResult({
      questions: [{ choices: ["We do", "The customer"], question: "Who pays?" }],
    }) as unknown as Awaited<ReturnType<typeof askAboutCourse>>,
  );
}

async function addDocument(
  organizationId: string,
  { text, title }: { text: string; title: string },
) {
  const source = await sourceFixture({
    extractedText: text,
    kind: "upload",
    organizationId,
    title,
    visibility: "private",
  });

  const document = foundRow(
    await db
      .insert(tables.brandDocuments)
      .values({
        audience: "team",
        organizationId,
        origin: "upload",
        readAt: new Date(),
        state: "ready",
        title,
        url: `sources/${randomUUID()}.pdf`,
      })
      .returning(),
  );

  await db
    .insert(tables.brandDocumentSources)
    .values({ documentId: document.id, sourceId: source.id });

  return document.id;
}

function ask(world: TeamsWorld, capability: TeamsCapability, sent: object, as: Persona = "writer") {
  return askLoosely(world, { as, capability, sent });
}

async function writeLessons(world: TeamsWorld, courseId: string) {
  const { organizationId } = world;

  const chapter = foundRow(
    await db.query.chapters.findFirst({ where: { homeCourseId: courseId } }),
  );

  const taught = RULES.filter((rule) => !REMOVED.includes(rule));

  const lessons = await Promise.all(
    [taught.slice(0, 9), taught.slice(9)].map(async (rules, position) => {
      const id = randomUUID();

      await db
        .insert(tables.lessons)
        .values({
          contentStatus: "completed",
          description: "Wait the right days.",
          estimatedMinutes: 4,
          homeChapterId: chapter.id,
          id,
          identityKey: `team:${organizationId}:lesson:${id}`,
          language: "en",
          level: "beginner",
          model: "test",
          normalizedTitle: `part ${position}`,
          organizationId,
          promptVersion: "test",
          runId: "test",
          slug: `part-${position}`,
          title: `Part ${position + 1}`,
          visibility: "private",
        });

      await db
        .insert(tables.chapterLessons)
        .values({ chapterId: chapter.id, lessonId: id, position });

      await libraryStepFixture({
        content: { text: rules.join(" "), title: "Wait" },
        kind: "explanation",
        lessonId: id,
      });

      return id;
    }),
  );

  await db
    .update(tables.courses)
    .set({ outlineStatus: "completed" })
    .where(eq(tables.courses.id, courseId));

  return lessons;
}

async function writtenCourse({ hasDocument = true, words = "wait the right days" } = {}) {
  const world = await makeTeamsWorld();
  await startPaying(world);
  const { organizationId } = world;

  const [policy] = await Promise.all([
    addDocument(organizationId, { text: RULES.join("\n"), title: "Refund policy.pdf" }),
    addDocument(organizationId, { text: PAY, title: "Pay scales.pdf" }),
  ]);

  const requestId = randomUUID();

  const started = await ask(world, startCourse, {
    documentIds: hasDocument ? [policy] : [],
    requestId,
    title: "Wait before a refund",
    words,
  });

  const trainingId = String(started.data?.trainingId);
  const course = await findPointCourse(requestId);

  if (!course) {
    throw new Error("The course wasn't started.");
  }

  await linkPickedDocuments({ ...run, course });
  const { batches, ...listed } = await listPointBatches(course);

  const found = await Promise.all(
    batches.map((batch) => readPointBatch({ ...run, batch, course })),
  );

  await savePoints({ ...listed, course, found: found.flat(), unread: [] });
  await askQuestions({ ...run, course });
  const lessonIds = await writeLessons(world, requestId);

  // As the press that has them written leaves it.
  await db.transaction((tx) =>
    changeBrief(tx, {
      change: () => ({ askedToWrite: new Date().toISOString() }),
      organizationId,
      trainingId,
    }),
  );

  const place = async () => {
    const { lots } = await listPointsToPlace(course);
    await Promise.all(lots.map((points) => placePoints({ ...run, course, points })));
    await endWork(world.db, course);
  };

  await place();
  return { batches, course, courseId: requestId, lessonIds, place, trainingId, world };
}

async function readTrainingBrief(world: TeamsWorld, trainingId: string) {
  const { brief } = foundRow(
    await world.db.query.teamsTrainings.findFirst({ where: { id: trainingId } }),
  );

  return readBrief(brief);
}

function listOpen(world: TeamsWorld, trainingId: string) {
  return world.db.query.teamsPoints.findMany({
    orderBy: { words: "asc" },
    where: { state: "open", trainingId },
  });
}

describe("what a course leaves out of its documents", () => {
  beforeEach(() => {
    mockReading();
  });

  it("finds the three rules of twenty that nobody taught, and nothing gives it until they're settled", async () => {
    const { course, lessonIds, trainingId, world } = await writtenCourse();
    const { organizationId } = world;
    const open = await listOpen(world, trainingId);

    expect(new Set(open.map(({ words }) => words))).toStrictEqual(new Set(REMOVED));

    await Promise.all(
      lessonIds.map((lessonId) => ask(world, markLessonRead, { lessonId, trainingId })),
    );

    await expect(ask(world, approveTraining, { trainingId })).resolves.toStrictEqual({
      reason: "openPoints",
      status: "refused",
    });

    const giving = () => findGivingProblem(db, { organizationId, trainingId });

    await expect(giving()).resolves.toBe("notReady");

    await world.db
      .update(tables.teamsTrainings)
      .set({ state: "ready" })
      .where(eq(tables.teamsTrainings.id, trainingId));

    await expect(giving()).resolves.toBe("openPoints");

    await world.db
      .update(tables.teamsTrainings)
      .set({ state: "draft" })
      .where(eq(tables.teamsTrainings.id, trainingId));

    await ask(world, settlePoints, {
      as: "leftOut",
      pointIds: open.map(({ id }) => id),
      trainingId,
      why: "Only for the warehouse",
    });

    await expect(ask(world, approveTraining, { trainingId })).resolves.toMatchObject({
      reason: "openQuestions",
    });

    const seen = await ask(world, seeTraining, { trainingId });
    const { questions } = seen.data as { questions: { id: string }[] };
    const [question] = questions;

    await ask(world, answerCourseQuestion, {
      answer: "We do",
      questionId: question?.id,
      trainingId,
    });

    const [answered] = await listOpen(world, course.trainingId);

    expect(answered?.words).toBe("Who pays? We do");

    await ask(world, settlePoints, { as: "companyPart", pointIds: [answered?.id], trainingId });

    await expect(ask(world, approveTraining, { trainingId })).resolves.toMatchObject({
      data: { state: "ready" },
    });

    await expect(giving()).resolves.toBeNull();

    const settled = await world.db.query.teamsPoints.findMany({
      where: { state: "leftOut", trainingId },
      with: { settledBy: { columns: { id: true, name: true } } },
    });

    expect(settled).toHaveLength(3);

    expect(settled.map(({ settledBy }) => settledBy?.name)).toStrictEqual([
      "Aisha Bello",
      "Aisha Bello",
      "Aisha Bello",
    ]);
  });

  it("holds the course to the rules somebody typed, with no document, and reads them once", async () => {
    const typed = [RULES[0], RULES[3]];

    const { course, courseId, trainingId, world } = await writtenCourse({
      hasDocument: false,
      words: `answer customers. ${typed.join(" ")}`,
    });

    await expect(listCourseRules(course, courseId)).resolves.toMatchObject(
      typed.map((rule) => ({ words: rule })),
    );

    await expect(listOpen(world, trainingId)).resolves.toMatchObject([{ words: RULES[3] }]);
    await expect(listPointBatches(course)).resolves.toMatchObject({ batches: [] });
  });

  it("holds a lesson's writer to the rule it was given, in the company's own words", async () => {
    const { courseId, lessonIds, place, trainingId, world } = await writtenCourse();
    const [open] = await listOpen(world, trainingId);

    await giveRulesToLessons({ courseId, lessonIds, rules: [{ id: open?.id ?? "", lesson: 1 }] });
    // Its first draft failed, so no lesson says it yet.
    await place();

    const lesson = foundRow(
      await db.query.lessons.findFirst({
        where: { id: foundRow(lessonIds[1]) },
        with: { homeChapter: { with: { homeCourse: true } } },
      }),
    );

    await expect(readTeamLessonBrief(lesson)).resolves.toContain(open?.words);
  });

  it("says nothing is missing until its lessons were written again and looked at", async () => {
    const { place, trainingId, world } = await writtenCourse();
    const [open] = await listOpen(world, trainingId);

    const isUnchecked = async () => {
      const seen = await ask(world, seeTraining, { trainingId });
      return (seen.data as { left: { isUnchecked: boolean } }).left.isUnchecked;
    };

    await expect(isUnchecked()).resolves.toBe(false);

    await ask(world, addPoints, { pointIds: [open?.id], trainingId });

    await expect(isUnchecked()).resolves.toBe(true);

    await place();

    await expect(isUnchecked()).resolves.toBe(false);
  });

  it("is asked for again when nobody is writing what's missing, however its run ended", async () => {
    const { courseId, lessonIds, trainingId, world } = await writtenCourse();

    const readWriting = async () => {
      const seen = await ask(world, seeTraining, { trainingId });
      const { editions } = seen.data as { editions: { lessons: { writing: string }[] }[] };
      return editions[0]?.lessons.map(({ writing }) => writing);
    };

    // As a lesson is left when its draft wasn't good enough to keep.
    await db
      .update(tables.lessons)
      .set({ contentStatus: "pending" })
      .where(eq(tables.lessons.id, lessonIds[1] ?? ""));

    await expect(readWriting()).resolves.toStrictEqual(["written", "failed"]);

    await expect(ask(world, writeWhatFailed, { trainingId })).resolves.toMatchObject({
      data: { lessons: 1 },
    });

    await expect(readWriting()).resolves.toStrictEqual(["written", "notStarted"]);

    const brief = await readTrainingBrief(world, trainingId);
    const since = "2026-01-01T00:00:00.000Z";
    const died = { by: "its run", pointIds: [], since, work: courseId };

    await world.db
      .update(tables.teamsTrainings)
      .set({ brief: toBrief({ ...brief, going: [died] }) })
      .where(eq(tables.teamsTrainings.id, trainingId));

    await expect(readWriting()).resolves.toStrictEqual(["written", "failed"]);
  });

  it("is opened to a writer again after our checks set it aside, and read again before a yes", async () => {
    const { lessonIds, trainingId, world } = await writtenCourse();
    const [, second = ""] = lessonIds;

    await ask(world, markLessonRead, { lessonId: second, trainingId });

    await db
      .update(tables.lessons)
      .set({ contentStatus: "failed", setAsideAt: new Date() })
      .where(eq(tables.lessons.id, second));

    // Asked of that lesson, a change never goes to another one.
    await expect(
      ask(world, changeInWords, { lessonId: second, trainingId, words: "Say how long" }),
    ).resolves.toMatchObject({ reason: "unwritten", status: "refused" });

    await expect(ask(world, writeWhatFailed, { trainingId })).resolves.toMatchObject({
      data: { lessons: 1 },
    });

    await expect(getLessonGenerationState(second)).resolves.toStrictEqual({ status: "notStarted" });

    const edition = foundRow(
      await world.db.query.teamsEditions.findFirst({ where: { trainingId } }),
    );

    expect(edition.readLessonIds).not.toContain(second);
  });

  it("stays closed until a changed document was read, however often it changes", async () => {
    const { course, trainingId, world } = await writtenCourse();
    const { organizationId } = world;
    const { documentIds } = await readTrainingBrief(world, trainingId);
    const changed = { documentId: documentIds[0] ?? "", sourceIds: [] };

    const readOwed = async () => {
      const { owed } = await readTrainingBrief(world, trainingId);
      return owed;
    };

    const press = async () => {
      await ask(world, checkCourse, { trainingId });

      return db.$count(
        tables.followUps,
        matching.followUps({ key: { like: "checkCourse%" }, userId: world.people.writer.userId }),
      );
    };

    // On a page left open since before somebody looked.
    await expect(press()).resolves.toBe(0);
    await expect(openChangedCourses(changed)).resolves.toStrictEqual([course]);

    const before = await listPointBatches(course);

    // It changes again while the pages listed before are read.
    await openChangedCourses(changed);
    await savePoints({ ...before, course, found: [], unread: [] });

    await expect(readOwed()).resolves.toMatchObject({ reading: expect.any(String) });
    await expect(listOwedCourses(organizationId)).resolves.toStrictEqual([course]);
    await expect(press()).resolves.toBe(1);

    const page = "No model can read this page. ".repeat(20);

    const readWithNoModel = async (extractedText: string) => {
      await db
        .update(tables.sources)
        .set({ extractedText })
        .where(matching.sources({ organizationId, title: "Refund policy.pdf" }));

      const { batches, ...listed } = await listPointBatches(course);
      const unread = batches.flat().filter(({ sourceId }) => sourceId !== null);
      await savePoints({ ...listed, course, found: [], unread });
      return unread.length;
    };

    await expect(readWithNoModel(page)).resolves.toBe(1);
    await expect(readOwed()).resolves.toMatchObject({ reading: null });
    // It isn't paid for again, as when another page changes.
    await expect(readWithNoModel(page)).resolves.toBe(0);

    const open = await listOpen(world, trainingId);
    const itself = open.filter(({ words }) => words.startsWith("No model can read this page."));

    // Nobody knows that it stopped saying the others, and a person decides on the page itself.
    expect(open).toHaveLength(4);
    expect(itself).toHaveLength(1);

    await expect(
      world.db.$count(tables.teamsPoints, matching.teamsPoints({ trainingId, words: "" })),
    ).resolves.toBe(0);

    const pointIds = itself.map(({ id }) => id);
    await ask(world, settlePoints, { as: "leftOut", pointIds, trainingId });

    await expect(readWithNoModel(`${page}It says one more thing.`)).resolves.toBe(1);
    await expect(listOpen(world, trainingId)).resolves.toHaveLength(4);

    await endContracts(organizationId);

    await db
      .update(tables.subscriptions)
      .set({ endedAt: new Date(), status: "canceled" })
      .where(eq(tables.subscriptions.referenceId, organizationId));

    // With nobody to pay for it, it waits for somebody's press.
    await expect(openChangedCourses(changed)).resolves.toStrictEqual([]);
    await expect(readOwed()).resolves.toMatchObject({ reading: expect.any(String) });
  });

  it("is looked at for everything asked of it by whoever ends last", async () => {
    const { course, courseId, trainingId, world } = await writtenCourse();
    const { organizationId } = world;
    const { documentIds } = await readTrainingBrief(world, trainingId);

    const open = (by: string) =>
      db.transaction((tx) => openWork(tx, { by, courseId, organizationId }));

    const look = (by: string) => takeLook({ ...course, by });

    // Its test is on its way too, and teaches no rule.
    await ask(world, writeCourseTest, { trainingId });
    await open("first");
    await openChangedCourses({ documentId: documentIds[0] ?? "", sourceIds: [] });

    await expect(look("first")).resolves.toBe("reading");

    // Somebody asks for a change while that one reads.
    await open("second");
    await savePoints({ ...(await listPointBatches(course)), course, found: [], unread: [] });

    await expect(look("first")).resolves.toBeNull();
    await expect(look("second")).resolves.toBe("check");

    const taught = foundRow(
      await world.db.query.teamsPoints.findFirst({ where: { state: "taught", trainingId } }),
    );

    // No model could judge that one, so what an earlier version taught doesn't count.
    await endCheck({ ...course, startedAt: new Date().toISOString(), unjudged: [taught] });

    await expect(look("second")).resolves.toBeNull();

    const left = await listOpen(world, trainingId);

    expect(left.map(({ id }) => id)).toContain(taught.id);

    await expect(readTrainingBrief(world, trainingId)).resolves.toMatchObject({
      going: [{ work: "test" }],
      owed: { check: null, reading: null },
    });
  });

  it("never reads the pay table for a course on refunds, in its rules, its lessons or its help", async () => {
    const { batches, courseId, lessonIds, world } = await writtenCourse();
    const said = JSON.stringify(batches);

    expect(said).toContain(RULES[0]);
    expect(said).not.toContain("91,400");

    const documents = await loadLessonDocuments({
      chapterId: null,
      courseId,
      lessonId: lessonIds[0] ?? "",
      query: "what does grade 7 earn, the pay table",
    });

    expect(JSON.stringify(documents)).not.toContain("91,400");
    expect(JSON.stringify(world.refunds)).not.toContain("91,400");
  });

  it("reads official texts for a course nobody picked a document for, as the library does", async () => {
    const { lessonIds, world } = await writtenCourse();
    const [lessonId = ""] = lessonIds;

    await expect(loadLessonLawsInput(lessonId)).resolves.toBeNull();

    await db
      .delete(tables.chapterSources)
      .where(
        matching.chapterSources({
          chapter: { homeCourse: { organizationId: world.organizationId } },
        }),
      );

    await expect(loadLessonLawsInput(lessonId)).resolves.toMatchObject({
      prompt: { isPrivate: true, lessonTitle: "Part 1" },
    });
  });

  it("opens a rule again when the words that taught it go, and keeps what a person settled", async () => {
    const { lessonIds, place, trainingId, world } = await writtenCourse();
    const [first = ""] = lessonIds;
    const [open] = await listOpen(world, trainingId);

    await ask(world, settlePoints, { as: "leftOut", pointIds: [open?.id], trainingId });

    await db
      .update(tables.steps)
      .set({ content: { text: "Ask your lead.", title: "Wait" } })
      .where(eq(tables.steps.lessonId, first));

    await place();

    const points = await world.db.query.teamsPoints.findMany({ where: { trainingId } });
    const states = points.map(({ state }) => state);

    expect(states.filter((state) => state === "leftOut")).toHaveLength(1);
    expect(states.filter((state) => state === "open")).toHaveLength(11);
  });

  it("has the closest lesson written again for a missing rule, on the company's bill", async () => {
    const { lessonIds, trainingId, world } = await writtenCourse();
    const open = await listOpen(world, trainingId);
    const pointIds = open.map(({ id }) => id);

    const priced = await ask(world, countLessonsToAdd, { pointIds, trainingId });
    const added = await ask(world, addPoints, { pointIds, trainingId });

    expect(added).toMatchObject({ status: "ready" });
    expect(priced).toStrictEqual(added);

    await expect(ask(world, addPoints, { pointIds, trainingId })).resolves.toStrictEqual(added);

    const owed = await db.query.followUps.findMany({
      where: { key: { like: "writeLessons%" }, userId: world.people.writer.userId },
    });

    expect(owed).toMatchObject([
      {
        input: {
          again: true,
          lessons: expect.arrayContaining([
            { holdId: expect.any(String), lessonId: expect.any(String) },
          ]),
        },
      },
    ]);

    const placed = await listOpen(world, trainingId);

    const theirs = new Set<string | null>(lessonIds);

    expect(placed.every(({ lessonId }) => theirs.has(lessonId))).toBe(true);
  });

  it("starts one course for one press, however many times it's sent, and none for a forged document", async () => {
    const world = await makeTeamsWorld();
    const stranger = await makeTeamsWorld();
    await startPaying(world);
    const theirs = await addDocument(stranger.organizationId, { text: PAY, title: "Pay.pdf" });
    const sent = { requestId: randomUUID(), title: "Close", words: "close the shop" };

    const [first, second] = await Promise.all([
      ask(world, startCourse, sent),
      ask(world, startCourse, sent),
    ]);

    expect(first).toStrictEqual(second);

    await expect(
      world.db.$count(tables.teamsTrainings, eq(tables.teamsTrainings.title, sent.title)),
    ).resolves.toBe(1);

    await expect(
      ask(world, startCourse, { ...sent, documentIds: [theirs], requestId: randomUUID() }),
    ).resolves.toStrictEqual({ reason: "documentGone", status: "refused" });
  });
});
