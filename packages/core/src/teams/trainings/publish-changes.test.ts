import { randomUUID } from "node:crypto";
import { setTimeout as pause } from "node:timers/promises";
import { placeDocumentPoints } from "@zoonk/ai/tasks/teams/place-document-points";
import { translateCourseOutline } from "@zoonk/ai/tasks/teams/translate-course-outline";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { setAiPrice } from "../../_test-utils/company-learner";
import { toRun } from "../../brands/problems/_test-utils/company-requests";
import { endWork } from "../_test-utils/end-work";
import { startPaying } from "../_test-utils/paying-team";
import { makeCourse } from "../_test-utils/teams-courses";
import { type Persona, type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { type TeamsCapability } from "../access/define-teams-capability";
import { runTeamsCapability } from "../access/run-teams-capability";
import { give } from "../giving/give";
import { previewGiving } from "../giving/preview-giving";
import { addLanguage, updateLanguage } from "../languages/add-language";
import { approveEdition } from "../languages/approve-edition";
import { hasLateLanguage } from "../languages/language-on-its-way";
import { readLanguageGap } from "../languages/language-pair";
import {
  findUntold,
  finishLanguage,
  nameLanguage,
  openStaleLessons,
} from "../languages/write-language";
import { closeWork, openWork, startLessons } from "../writing/course-work";
import { listWaitingLessons } from "../writing/waiting-lessons";
import { readBrief } from "./brief";
import { markLessonRead } from "./change-training";
import { findTeachableCourse } from "./find-teachable-course";
import { noteCourseChange } from "./note-course-change";
import { dropCourseChanges, publishCourseChanges } from "./publish-changes";
import { seeTraining } from "./see-training";
import { settlePoints } from "./settle-points";
import { readTeamLessonBrief } from "./team-lesson-brief";
import { findGivingProblem } from "./whats-left";
import { addPoints, changeInWords } from "./write-points";

const run = { workflowRunId: "test" };

/** What happens in one millisecond has no order. */
const CLOCK_TICK = 2;

async function ask(
  world: TeamsWorld,
  capability: TeamsCapability,
  sent: object,
  persona: Persona = "victor",
) {
  const answer = await world.as(persona, () =>
    runTeamsCapability({ capability, company: world.address, sent }),
  );

  return answer as { data?: Record<string, unknown>; reason?: string; status: string };
}

function say(lessonId: string, text: string) {
  return libraryStepFixture({ content: { text, title: "Say" }, kind: "explanation", lessonId });
}

async function readScreens(lessonId: string) {
  const steps = await db.query.steps.findMany({
    orderBy: { version: "asc" },
    where: { lessonId, retiredAt: { isNull: true } },
  });

  return JSON.stringify(steps.map(({ content }) => content));
}

/** What the write of a correction by hand does as it ends, after whatever came before it. */
async function correct({ organizationId, people }: TeamsWorld, lessonId: string) {
  await pause(CLOCK_TICK);

  await db.transaction((tx) =>
    noteCourseChange(tx, {
      byHand: true,
      changes: [],
      deciderId: people.writer.userId ?? "",
      now: new Date(),
      organizationId,
      units: [{ id: lessonId, kind: "lesson" }],
    }),
  );
}

async function takenCourse() {
  const world = await makeTeamsWorld();
  await startPaying(world);
  const { draft, organizationId, people } = world;
  const { courseId, lessonId, pointId, trainingId } = draft;

  await Promise.all([
    say(lessonId, "Above $2,000, a lead agrees."),
    world.db
      .update(tables.teamsTrainings)
      .set({ brief: {}, state: "ready" })
      .where(eq(tables.teamsTrainings.id, trainingId)),
    world.db
      .update(tables.teamsEditions)
      .set({ readyAt: new Date() })
      .where(eq(tables.teamsEditions.trainingId, trainingId)),
    world.db
      .insert(tables.teamsWorks)
      .values([
        {
          assignmentId: world.refunds.assignmentId,
          doneOn: new Date(),
          kind: "training",
          personId: people.carla.id,
          trainingId,
          trainingVersion: 1,
        },
      ]),
  ]);

  const waiting = async () => {
    const [lesson] = await listWaitingLessons(db, { lessonIds: [lessonId], organizationId });
    return lesson;
  };

  const writeWaiting = async (text: string) => {
    const lesson = await waiting();
    const id = lesson?.id ?? "";
    await say(id, text);

    await db
      .update(tables.lessons)
      .set({ contentStatus: "completed" })
      .where(eq(tables.lessons.id, id));

    await endWork(world.db, { courseId, organizationId, trainingId });
    return id;
  };

  await ask(world, addPoints, { pointIds: [pointId], trainingId });
  return { ...draft, organizationId, waiting, world, writeWaiting };
}

describe("a new version of a course people take", () => {
  beforeEach(() => {
    setAiPrice();
  });

  it("reaches nobody until somebody opened it and said yes, and then only whoever took it hears", async () => {
    const taken = await takenCourse();
    const { courseId, lessonId, organizationId, pointId, trainingId, waiting, world } = taken;
    const { writeWaiting } = taken;

    const publish = (persona?: Persona) =>
      ask(
        world,
        publishCourseChanges,
        { news: "A lead agrees above $500 now.", trainingId },
        persona,
      );

    await expect(publish()).resolves.toMatchObject({ reason: "unwritten" });

    const waitingId = await writeWaiting("Above $500, a lead agrees.");

    await expect(readScreens(lessonId)).resolves.not.toContain("$500");
    await expect(publish()).resolves.toMatchObject({ reason: "unread" });

    // Reading the lesson people have says nothing about the new one.
    await ask(world, markLessonRead, { lessonId, trainingId });

    await expect(publish()).resolves.toMatchObject({ reason: "unread" });

    await ask(world, markLessonRead, { lessonId: waitingId, trainingId });

    await expect(publish()).resolves.toMatchObject({ reason: "openPoints" });

    await ask(world, settlePoints, { as: "taught", pointIds: [pointId], trainingId });

    await expect(findGivingProblem(db, { organizationId, trainingId })).resolves.toBe("openPoints");

    await expect(publish("writer")).resolves.toMatchObject({ reason: "keeperOnly" });

    const look = { by: "its look", courseId, organizationId };
    await db.transaction((tx) => openWork(tx, { ...look, kind: "look" }));

    await expect(publish()).resolves.toMatchObject({ reason: "unchecked" });

    await closeWork(look);

    await expect(publish()).resolves.toMatchObject({ data: { lessons: 1 } });
    await expect(findGivingProblem(db, { organizationId, trainingId })).resolves.toBeNull();
    await expect(readScreens(lessonId)).resolves.toContain("$500");
    await expect(waiting()).resolves.toBeUndefined();

    const news = await world.db.query.teamsWorks.findMany({
      where: { assignment: { kind: "news", trainingId } },
    });

    expect(news.map(({ personId }) => personId)).toStrictEqual([world.people.carla.id]);

    const editions = await world.db.query.teamsEditions.findMany({
      orderBy: { language: "asc" },
      where: { trainingId },
    });

    expect(editions).toMatchObject([
      { behindSince: null, language: "en", readLessonIds: [lessonId] },
      { behindSince: expect.any(Date), language: "es" },
    ]);
  });

  it("is asked for once for each rule, however often that rule is sent", async () => {
    const { lessonId, pointId, trainingId, waiting, world } = await takenCourse();
    const first = await waiting();
    await ask(world, addPoints, { pointIds: [pointId], trainingId });

    await expect(waiting()).resolves.toStrictEqual(first);

    const change = { lessonId, trainingId, words: "Say what to do on a Sunday." };
    const send = () => ask(world, changeInWords, change);
    await Promise.all([send(), send()]);
    const second = await waiting();

    expect(second?.id).not.toBe(first?.id);

    await send();

    await expect(waiting()).resolves.toStrictEqual(second);

    await expect(
      world.db.$count(
        tables.teamsPoints,
        matching.teamsPoints({ trainingId, words: change.words }),
      ),
    ).resolves.toBe(1);
  });

  it("loses the rule that somebody corrects out of it before the yes", async () => {
    const { lessonId, pointId, world, writeWaiting } = await takenCourse();
    const waitingId = await writeWaiting("Above $500, a lead agrees.");

    // As the look at the new version left it: a rule hangs from the lesson people have.
    await world.db
      .update(tables.teamsPoints)
      .set({ lessonId, state: "taught", why: "Above $500, a lead agrees." })
      .where(eq(tables.teamsPoints.id, pointId));

    const readState = async () => {
      const point = foundRow(
        await world.db.query.teamsPoints.findFirst({ where: { id: pointId } }),
      );

      return point.state;
    };

    await correct(world, waitingId);

    await expect(readState()).resolves.toBe("taught");

    await db
      .update(tables.steps)
      .set({ content: { text: "Ask your lead.", title: "Say" } })
      .where(eq(tables.steps.lessonId, waitingId));

    await correct(world, waitingId);

    await expect(readState()).resolves.toBe("open");
  });

  it("goes away when nobody wants it, and the course is looked at again as it was", async () => {
    const { lessonId, trainingId, waiting, world, writeWaiting } = await takenCourse();
    await writeWaiting("Above $500, a lead agrees.");

    await expect(ask(world, dropCourseChanges, { trainingId })).resolves.toMatchObject({
      data: { dropped: 1 },
    });

    await expect(waiting()).resolves.toBeUndefined();
    await expect(readScreens(lessonId)).resolves.toContain("$2,000");

    await expect(
      world.db.$count(tables.teamsPoints, matching.teamsPoints({ state: "open", trainingId })),
    ).resolves.toBe(1);

    const { userId } = world.people.victor;

    await expect(
      db.$count(tables.followUps, matching.followUps({ key: { like: "checkCourse%" }, userId })),
    ).resolves.toBe(1);

    const { brief } = foundRow(
      await world.db.query.teamsTrainings.findFirst({ where: { id: trainingId } }),
    );

    expect(readBrief(brief).owed.check).not.toBeNull();
  });
});

function mockTold(state: "missing" | "taught") {
  vi.mocked(placeDocumentPoints).mockImplementation(
    async ({ rules }) =>
      toRun({
        points: rules.map((words) =>
          state === "taught" ? { lesson: 0, state, words } : { lesson: null, state, why: null },
        ),
      }) as unknown as Awaited<ReturnType<typeof placeDocumentPoints>>,
  );
}

async function readyCourse({ limit }: { limit?: number } = {}) {
  const world = await makeTeamsWorld();
  await startPaying(world, { limit });
  const { draft, organizationId } = world;
  const { courseId, trainingId } = draft;
  const course = await findTeachableCourse(db, { courseId, organizationId });

  await Promise.all([
    ...(course?.lessons.map(({ id }) => say(id, "Above $2,000, a lead agrees.")) ?? []),
    world.db
      .update(tables.teamsTrainings)
      .set({ brief: {}, state: "ready" })
      .where(eq(tables.teamsTrainings.id, trainingId)),
    world.db
      .update(tables.teamsPoints)
      .set({ lessonId: draft.lessonId, state: "taught", why: "Above $2,000, a lead agrees." })
      .where(eq(tables.teamsPoints.trainingId, trainingId)),
  ]);

  const [, secondId = ""] = course?.lessons.map(({ id }) => id) ?? [];
  return { ...draft, organizationId, secondId, world };
}

async function addPortuguese({
  trainingId,
  world,
  organizationId,
}: Pick<Awaited<ReturnType<typeof readyCourse>>, "organizationId" | "trainingId" | "world">) {
  const requestId = randomUUID();
  const sent = { language: "pt", requestId, trainingId };
  const added = await ask(world, addLanguage, sent, "writer");
  const course = { courseId: requestId, organizationId, trainingId };

  /** Its writers begin to read the first language. What they wrote comes with `end`. */
  const start = async (lessonIds: readonly string[]) => {
    await pause(CLOCK_TICK);

    await db.transaction((tx) =>
      startLessons(tx, { by: "its run", courseId: requestId, lessonIds, organizationId }),
    );

    return {
      end: async (text = "Acima de $2.000, um líder concorda.") => {
        await Promise.all(lessonIds.map((id) => say(id, text)));

        await db
          .update(tables.lessons)
          .set({ contentStatus: "completed" })
          .where(matching.lessons({ id: { in: [...lessonIds] } }));

        await closeWork({ by: "its run", courseId: requestId, organizationId });
      },
    };
  };

  const listLessonIds = async () => {
    const found = await findTeachableCourse(db, { courseId: requestId, organizationId });
    return found?.lessons.map(({ id }) => id) ?? [];
  };

  const writeAll = async () => {
    const writing = await start(await listLessonIds());
    await writing.end();
  };

  const readGap = () => readLanguageGap(db, course);

  const readEdition = () =>
    world.db.query.teamsEditions.findFirst({ where: { courseId: requestId } });

  return { added, course, listLessonIds, readEdition, readGap, sent, start, writeAll };
}

describe("a course in one more language", () => {
  beforeEach(() => {
    setAiPrice();

    vi.mocked(translateCourseOutline).mockImplementation(
      async ({ lessons, title }) =>
        toRun({
          description: `pt ${title}`,
          lessons: lessons.map((lesson) => ({
            canDo: `pt ${lesson.canDo}`,
            description: `pt ${lesson.description}`,
            title: `pt ${lesson.title}`,
          })),
          title: `pt ${title}`,
        }) as unknown as Awaited<ReturnType<typeof translateCourseOutline>>,
    );
  });

  it("isn't written for a course nobody said yes to", async () => {
    const world = await makeTeamsWorld();
    await startPaying(world);
    const { trainingId } = world.draft;

    await expect(
      ask(world, addLanguage, { language: "pt", requestId: randomUUID(), trainingId }),
    ).resolves.toMatchObject({ reason: "notReady" });
  });

  it("is given once every lesson is written and says every rule, however often it's asked for", async () => {
    const ready = await readyCourse();
    const { world } = ready;
    mockTold("taught");
    const { added, course, readEdition, sent, writeAll } = await addPortuguese(ready);

    await expect(ask(world, addLanguage, sent, "writer")).resolves.toMatchObject({
      data: added.data,
    });

    await nameLanguage({ ...run, course });
    await nameLanguage({ ...run, course });
    await finishLanguage({ course, untold: await findUntold({ ...run, course }) });

    await expect(readEdition()).resolves.toMatchObject({ readyAt: null });

    await writeAll();
    await finishLanguage({ course, untold: await findUntold({ ...run, course }) });

    await expect(readEdition()).resolves.toMatchObject({ readyAt: expect.any(Date) });

    await expect(
      db.$count(
        tables.lessons,
        matching.lessons({ homeChapter: { homeCourseId: course.courseId } }),
      ),
    ).resolves.toBe(2);
  });

  it("reaches whoever reads it once it's there, and nobody begins it in another one meanwhile", async () => {
    const ready = await readyCourse();
    const { trainingId, world } = ready;
    const { nina, noah } = world.people;
    mockTold("taught");

    await Promise.all([
      world.db
        .update(tables.teamsEditions)
        .set({ readyAt: new Date() })
        .where(matching.teamsEditions({ language: "en", trainingId })),
      world.db
        .update(tables.teamsPeople)
        .set({ language: "pt" })
        .where(eq(tables.teamsPeople.id, nina.id)),
    ]);

    const to = { kind: "some", personIds: [nina.id, noah.id] };
    const what = { kind: "training", trainingId };

    await expect(ask(world, previewGiving, { to, what })).resolves.toMatchObject({
      data: {
        languages: [
          { language: "en", state: "ready" },
          { language: "pt", state: "missing" },
        ],
        lessonsToWrite: 2,
      },
    });

    // Leo leads them and doesn't write courses.
    await expect(ask(world, previewGiving, { to, what }, "leo")).resolves.toMatchObject({
      data: { lessonsToWrite: null },
    });

    const { course, writeAll } = await addPortuguese(ready);

    await expect(ask(world, previewGiving, { to, what })).resolves.toMatchObject({
      data: { languages: [{ state: "ready" }, { language: "pt", state: "onItsWay" }] },
    });

    await ask(world, give, { by: null, everyMonths: null, to, what, whoeverJoins: false });

    const whoHasIt = async () => {
      const works = await world.db.query.teamsWorks.findMany({
        where: { kind: "training", trainingId },
      });

      return works.map(({ personId }) => personId);
    };

    await expect(whoHasIt()).resolves.toStrictEqual([noah.id]);

    // Somebody waits a day at most, and then the main language is theirs.
    const tomorrow = new Date(Date.now() + 25 * 60 * 60 * 1000);

    await expect(hasLateLanguage(world.db, new Date())).resolves.toBe(false);
    await expect(hasLateLanguage(world.db, tomorrow)).resolves.toBe(true);

    await nameLanguage({ ...run, course });
    await writeAll();
    await finishLanguage({ course, untold: {} });
    await finishLanguage({ course, untold: {} });

    const given = await whoHasIt();

    expect(given.toSorted()).toStrictEqual([nina.id, noah.id].toSorted());

    await expect(
      world.db.$count(
        tables.teamsMessages,
        matching.teamsMessages({ kind: "given", personId: nina.id }),
      ),
    ).resolves.toBe(1);
  });

  it("waits for somebody who speaks it when a rule got lost on the way", async () => {
    const ready = await readyCourse();
    const { lessonId, trainingId, world } = ready;
    mockTold("missing");
    const { added, course, listLessonIds, readEdition, writeAll } = await addPortuguese(ready);
    await nameLanguage({ ...run, course });
    await writeAll();
    const untold = await findUntold({ ...run, course });
    await finishLanguage({ course, untold });

    const [first = "", second = ""] = await listLessonIds();

    expect(untold).toStrictEqual({ [first]: ["big-orders"], [second]: [] });
    await expect(readEdition()).resolves.toMatchObject({ readyAt: null });

    const sent = { editionId: added.data?.editionId, trainingId };

    await expect(ask(world, approveEdition, sent)).resolves.toMatchObject({ reason: "unread" });

    await ask(world, markLessonRead, { lessonId: first, trainingId });
    await ask(world, markLessonRead, { lessonId: second, trainingId });

    await expect(ask(world, approveEdition, sent)).resolves.toMatchObject({ status: "ready" });
    await expect(readEdition()).resolves.toMatchObject({ readyAt: expect.any(Date) });

    // Once the first one says something else, they said yes to what it said before.
    await correct(world, lessonId);

    await expect(ask(world, approveEdition, sent)).resolves.toMatchObject({ reason: "unread" });
  });

  it("has a lesson written again when the first one changed after its writer read it, and once", async () => {
    const ready = await readyCourse();
    const { lessonId, trainingId, world } = ready;
    mockTold("taught");
    const portuguese = await addPortuguese(ready);
    const { added, course, listLessonIds, readEdition, readGap, start } = portuguese;
    await nameLanguage({ ...run, course });
    const writing = await start(await listLessonIds());
    // Corrected by hand while this one is written from what it said before.
    await correct(world, lessonId);
    await writing.end();
    await finishLanguage({ course, untold: {} });

    await expect(readEdition()).resolves.toMatchObject({
      behindSince: expect.any(Date),
      readyAt: expect.any(Date),
    });

    await expect(readGap()).resolves.toMatchObject({ isBehind: true, toWrite: 1 });

    // A slip corrected in it doesn't make it say what the first one says.
    const [first = ""] = await listLessonIds();
    await correct(world, first);

    await expect(readGap()).resolves.toMatchObject({ isBehind: true, toWrite: 1 });

    await expect(
      ask(world, updateLanguage, { editionId: added.data?.editionId, trainingId }),
    ).resolves.toMatchObject({ status: "ready" });

    const again = await start(await openStaleLessons(course));
    await again.end("Acima de $500, um líder concorda.");

    // Asked again, as when another lesson of the same update failed.
    await expect(openStaleLessons(course)).resolves.toStrictEqual([]);

    await finishLanguage({ course, untold: {} });

    await expect(readEdition()).resolves.toMatchObject({ behindSince: null });
    await expect(readGap()).resolves.toMatchObject({ isBehind: false, toWrite: 0 });
  });

  it("follows a version people get by a yes after it was written, and never hears of it before", async () => {
    const taken = await takenCourse();
    const { lessonId, pointId, trainingId, world, writeWaiting } = taken;
    mockTold("missing");
    const waitingId = await writeWaiting("Above $500, a lead agrees.");

    // As the look at the new version left it. Nobody said yes to it yet.
    await world.db
      .update(tables.teamsPoints)
      .set({ lessonId, state: "taught" })
      .where(eq(tables.teamsPoints.id, pointId));

    const { course, listLessonIds, readGap, writeAll } = await addPortuguese(taken);
    await nameLanguage({ ...run, course });
    await writeAll();
    const untold = await findUntold({ ...run, course });
    await finishLanguage({ course, untold });

    expect(Object.values(untold).flat()).toStrictEqual([]);
    await expect(readGap()).resolves.toMatchObject({ isBehind: false });

    await ask(world, markLessonRead, { lessonId: waitingId, trainingId });

    await expect(
      ask(world, publishCourseChanges, { news: null, trainingId }),
    ).resolves.toMatchObject({ data: { lessons: 1 } });

    await expect(readGap()).resolves.toMatchObject({ isBehind: true, toWrite: 1 });
    await expect(openStaleLessons(course)).resolves.toHaveLength(1);

    // Its new version waits for room on the bill, and somebody corrects the lesson themselves.
    const lessonIds = await listLessonIds();
    await Promise.all(lessonIds.map((id) => correct(world, id)));

    await expect(
      listWaitingLessons(db, { lessonIds, organizationId: course.organizationId }),
    ).resolves.toStrictEqual([]);
  });

  it("has the lesson that lost a rule written again, its writer hears which, and a yes settles it for good", async () => {
    const ready = await readyCourse();
    const { lessonId, secondId, trainingId, world } = ready;
    mockTold("taught");
    const portuguese = await addPortuguese(ready);
    const { added, course, listLessonIds, readEdition, readGap, start, writeAll } = portuguese;
    await nameLanguage({ ...run, course });
    await writeAll();
    await finishLanguage({ course, untold: await findUntold({ ...run, course }) });

    const update = async () => {
      const lessonIds = await openStaleLessons(course);
      const writing = await start(lessonIds);
      await writing.end();
      await finishLanguage({ course, untold: await findUntold({ ...run, course }) });
      return lessonIds;
    };

    await correct(world, lessonId);
    mockTold("missing");
    await update();

    await expect(readGap()).resolves.toMatchObject({ isBehind: true, toWrite: 1 });

    const [versionId = ""] = await update();

    const lesson = foundRow(
      await db.query.lessons.findFirst({
        where: { id: versionId },
        with: { homeChapter: { with: { homeCourse: true } } },
      }),
    );

    await expect(readTeamLessonBrief(lesson)).resolves.toContain(
      "Above $2,000, a lead has to agree.",
    );

    // The page opens what people get next, and only that has to be read.
    const seen = await ask(world, seeTraining, { trainingId });
    const { editions } = seen.data as { editions: { language: string; lessons: object[] }[] };
    const pt = editions.find(({ language }) => language === "pt");

    expect(pt).toMatchObject({
      lessons: [{ id: versionId, isUnsure: true }, { isUnsure: false }],
      untold: ["Above $2,000, a lead has to agree."],
    });

    // Somebody adds the rule to it by hand, so nothing is called lost and nothing goes over what they wrote.
    await correct(world, versionId);

    await expect(readGap()).resolves.toMatchObject({ isBehind: true, toWrite: 0 });

    const sent = { editionId: added.data?.editionId, trainingId };

    await expect(ask(world, approveEdition, sent)).resolves.toMatchObject({ reason: "unread" });

    await ask(world, markLessonRead, { lessonId: versionId, trainingId });

    await expect(ask(world, approveEdition, sent)).resolves.toMatchObject({ status: "ready" });
    await expect(readGap()).resolves.toMatchObject({ isBehind: false, toWrite: 0 });

    // Another lesson changes later. The one they said yes to isn't looked at again.
    await correct(world, secondId);

    await expect(update()).resolves.toHaveLength(1);
    await expect(readEdition()).resolves.toMatchObject({ behindSince: null });

    // Asked for on a lesson in Portuguese, a change goes to the one it says again, whatever words it shares.
    const [asked] = await listLessonIds();
    const words = "Acima de $900, a Ana concorda.";
    await ask(world, changeInWords, { lessonId: asked, trainingId, words }, "writer");

    await expect(
      world.db.query.teamsPoints.findFirst({ where: { trainingId, words } }).then(foundRow),
    ).resolves.toMatchObject({ lessonId });
  });

  it("isn't begun when the limit has no room for every lesson of it", async () => {
    const ready = await readyCourse({ limit: 1.5 });

    await expect(addPortuguese(ready)).resolves.toMatchObject({
      added: { reason: "limitFull", status: "refused" },
    });
  });

  it("is named whole again once the first language got another lesson", async () => {
    const ready = await readyCourse();
    const { courseId, organizationId } = ready;
    mockTold("taught");
    const { course, readEdition, readGap, writeAll } = await addPortuguese(ready);
    await nameLanguage({ ...run, course });
    await writeAll();
    await finishLanguage({ course, untold: {} });

    const { lessonIds } = await makeCourse({ organizationId });
    const [another = ""] = lessonIds;

    const { chapterId } = foundRow(
      await db.query.courseChapters.findFirst({ where: { courseId } }),
    );

    await db.insert(tables.chapterLessons).values({ chapterId, lessonId: another, position: 9 });

    await expect(readGap()).resolves.toMatchObject({ isBehind: true, toWrite: 3 });

    await nameLanguage({ ...run, course });
    await nameLanguage({ ...run, course });

    const translated = await findTeachableCourse(db, { courseId: course.courseId, organizationId });

    expect(translated?.lessons.map(({ isWritten }) => isWritten)).toStrictEqual([
      false,
      false,
      false,
    ]);

    await expect(readEdition()).resolves.toMatchObject({ readyAt: null });
  });
});
