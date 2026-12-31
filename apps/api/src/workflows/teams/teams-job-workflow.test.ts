import { randomUUID } from "node:crypto";
import { placeDocumentPoints } from "@zoonk/ai/tasks/teams/place-document-points";
import { readDocumentPoints } from "@zoonk/ai/tasks/teams/read-document-points";
import { translateCourseOutline } from "@zoonk/ai/tasks/teams/translate-course-outline";
import { UnusableOutputError } from "@zoonk/ai/unusable-output";
import { placeHolds } from "@zoonk/core/brands/billing/holds";
import { type TeamsJob, type WritingPayer, getTeamsJobTurn } from "@zoonk/core/teams/jobs";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sleep } from "workflow";
import { getRun } from "workflow/api";
import { HookConflictError } from "workflow/errors";
import {
  getBillPeriod,
  listCharges,
} from "../../../../../packages/core/src/_test-utils/company-learner";
import { chargeHold, settleHold } from "../../../../../packages/core/src/brands/billing/charges";
import { payingTeam } from "../../../../../packages/core/src/teams/_test-utils/paying-team";
import { spendOn } from "../../../../../packages/core/src/teams/_test-utils/spend-on";
import { makeCourse } from "../../../../../packages/core/src/teams/_test-utils/teams-courses";
import {
  type Brief,
  changeBrief,
  readBrief,
  toBrief,
} from "../../../../../packages/core/src/teams/trainings/brief";
import { createTraining } from "../../../../../packages/core/src/teams/trainings/create-training";
import { noteCourseChange } from "../../../../../packages/core/src/teams/trainings/note-course-change";
import { findPointCourse } from "../../../../../packages/core/src/teams/trainings/points/read-points";
import { openWork } from "../../../../../packages/core/src/teams/writing/course-work";
import { holdReading } from "../../../../../packages/core/src/teams/writing/hold-reading";
import { requestWriting } from "../../../../../packages/core/src/teams/writing/request-writing";
import { getStartMock } from "../_test-utils/start-mock";
import { type LessonPayer } from "../brands/pay-lesson";
import { answerProblemWorkflow } from "../brands/problems/answer-problem-workflow";
import { lessonContentWorkflow } from "../lessons/lesson-content-workflow";
import { chapterCoversWorkflow } from "../lessons/lesson-covers-workflow";
import { startTeamsJob } from "./start-teams-job";
import { teamsJobWorkflow } from "./teams-job-workflow";

vi.mock("@zoonk/ai/tasks/teams/place-document-points", () => ({ placeDocumentPoints: vi.fn() }));
vi.mock("@zoonk/ai/tasks/teams/read-document-points", () => ({ readDocumentPoints: vi.fn() }));

vi.mock("@zoonk/ai/tasks/teams/translate-course-outline", () => ({
  translateCourseOutline: vi.fn(),
}));

type Writing = { lessonId: string; payer: LessonPayer };

function listWritings(): Writing[] {
  return getStartMock()
    .mock.calls.filter(([workflow]) => workflow === lessonContentWorkflow)
    .map(([, args]) => (args as [Writing])[0]);
}

function findNaming() {
  return getStartMock().mock.calls.find(([workflow]) => workflow === answerProblemWorkflow);
}

function everyRunEnds(
  status: "completed" | "failed",
  { named = "ready" }: { named?: "missing" | "ready" } = {},
): void {
  vi.mocked(getRun).mockReturnValue({
    exists: Promise.resolve(true),
    returnValue: Promise.resolve({ status: named }),
    status: Promise.resolve(status),
  } as unknown as ReturnType<typeof getRun>);
}

async function askedCourse(kind: "company" | "free") {
  const { organizationId } = await payingTeam();
  const course = await makeCourse({ contentStatus: "pending", organizationId });

  await db.transaction((tx) =>
    createTraining(tx, { course: { id: course.courseId }, organizationId, title: "Refunds" }),
  );

  const requestId = randomUUID();
  const { courseId } = course;
  await db.transaction((tx) => openWork(tx, { by: requestId, courseId, organizationId }));

  const held =
    kind === "company"
      ? await db.transaction((tx) =>
          placeHolds(tx, {
            asks: [{ id: requestId, micros: 1000, work: "outline" }],
            now: new Date(),
            organizationId,
          }),
        )
      : null;

  const payer: WritingPayer =
    kind === "company"
      ? { kind, organizationId }
      : { kind, organizationId, trainingId: randomUUID() };

  return {
    ...course,
    job: {
      courseId: course.courseId,
      holdId: held?.status === "held" ? (held.ids[0] ?? null) : null,
      job: "writeCourse" as const,
      payer,
      requestId,
    },
    organizationId,
  };
}

async function askedLanguage({ limit }: { limit?: number } = {}) {
  const { organizationId } = await payingTeam({ limit });

  const [first, spanish] = await Promise.all([
    makeCourse({ organizationId }),
    makeCourse({ chapters: [], language: "es", organizationId }),
  ]);

  const { id: trainingId } = foundRow(
    await db
      .insert(tables.teamsTrainings)
      .values({ organizationId, state: "ready", title: "Refunds" })
      .returning(),
  );

  for (const [courseId, language] of [
    [first.courseId, "en"],
    [spanish.courseId, "es"],
  ] as const) {
    // oxlint-disable-next-line no-await-in-loop -- The first one made is the training's own language.
    await db
      .insert(tables.teamsEditions)
      .values({ courseId, language, organizationId, trainingId });
  }

  const requestId = randomUUID();

  const held = await db.transaction((tx) =>
    placeHolds(tx, {
      asks: [{ id: requestId, micros: 1000, work: "outline" }],
      now: new Date(),
      organizationId,
    }),
  );

  return {
    job: {
      courseId: spanish.courseId,
      holdId: held.status === "held" ? (held.ids[0] ?? null) : null,
      job: "writeLanguage" as const,
      payer: { kind: "company" as const, organizationId },
      requestId,
    },
    organizationId,
    trainingId,
  };
}

function mockOutline(): void {
  vi.mocked(translateCourseOutline).mockImplementation(
    async ({ lessons }) =>
      ({
        data: {
          description: "Devuelve el dinero como lo hacemos.",
          lessons: lessons.map(({ title }) => ({
            canDo: `es ${title}`,
            description: `es ${title}`,
            title: `es ${title}`,
          })),
          title: "Reembolsos",
        },
      }) as unknown as Awaited<ReturnType<typeof translateCourseOutline>>,
  );
}

const TYPED = "Only the driver says yes.";

/** A written course whose one rule somebody typed, and what they typed changed since. */
async function changedCourse() {
  const { job, lessonIds, organizationId } = await askedCourse("company");
  const { courseId } = job;

  await db
    .update(tables.lessons)
    .set({ contentStatus: "completed" })
    .where(matching.lessons({ homeChapter: { homeCourseId: courseId } }));

  const { id: trainingId } = foundRow(
    await db.query.teamsTrainings.findFirst({ where: { organizationId } }),
  );

  const changeBriefTo = async (change: (brief: Brief) => Partial<Brief>) => {
    await db.transaction((tx) => changeBrief(tx, { change, organizationId, trainingId }));
  };

  const owe = (what: keyof Brief["owed"]) =>
    changeBriefTo(({ owed }) => ({ owed: { ...owed, [what]: new Date().toISOString() } }));

  await changeBriefTo(() => ({ words: TYPED }));
  await owe("reading");

  const readTraining = async () => {
    const { brief, points } = foundRow(
      await db.query.teamsTrainings.findFirst({
        where: { id: trainingId },
        with: { points: true },
      }),
    );

    const { going, owed } = readBrief(brief);
    return { going, owed, states: points.map(({ state }) => state) };
  };

  /** What the write of a correction by hand does as it ends. */
  const correct = () =>
    db.transaction((tx) =>
      noteCourseChange(tx, {
        byHand: true,
        changes: [],
        deciderId: "",
        now: new Date(),
        organizationId,
        units: [{ id: lessonIds[0] ?? "", kind: "lesson" }],
      }),
    );

  return { correct, job: { ...job, job: "checkCourse" as const }, owe, readTraining, trainingId };
}

function mockReading(): void {
  vi.mocked(readDocumentPoints).mockResolvedValue({
    data: { points: [{ isAboutNeed: true, page: 0, words: TYPED }] },
  } as unknown as Awaited<ReturnType<typeof readDocumentPoints>>);
}

function taught(): Awaited<ReturnType<typeof placeDocumentPoints>> {
  return { data: { points: [{ lesson: 0, state: "taught", words: TYPED }] } } as unknown as Awaited<
    ReturnType<typeof placeDocumentPoints>
  >;
}

async function giveOurs({ courseId, lessonIds }: { courseId: string; lessonIds: string[] }) {
  const [{ organizationId }, user] = await Promise.all([payingTeam(), userFixture()]);

  await db.transaction(async (tx) => {
    await createTraining(tx, { course: { id: courseId }, organizationId, title: "Excel" });

    // Pressing it is the yes: one of ours is never a draft.
    await tx
      .update(tables.teamsTrainings)
      .set({ state: "ready" })
      .where(eq(tables.teamsTrainings.organizationId, organizationId));

    await requestWriting(tx, {
      lessons: lessonIds,
      payer: { kind: "company", organizationId },
      userId: user.id,
    });
  });

  const { input } = foundRow(
    await db.query.followUps.findFirst({ where: { kind: "teams", userId: user.id } }),
  );

  return { job: input as TeamsJob, organizationId };
}

describe(teamsJobWorkflow, () => {
  beforeEach(() => {
    getStartMock().mockResolvedValue({ runId: "writing-run" } as never);
    everyRunEnds("completed");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("names and writes a company's course on its holds, and gives back what's left", async () => {
    const { chapterIds, job, lessonIds, organizationId } = await askedCourse("company");

    await teamsJobWorkflow(job);

    expect(findNaming()?.[1]).toStrictEqual([
      { analytics: { holdId: job.holdId }, target: { id: job.courseId, kind: "team" } },
    ]);

    // The pictures of what was named, on the same hold.
    expect(
      getStartMock().mock.calls.flatMap(([workflow, args]) =>
        workflow === chapterCoversWorkflow ? args : [],
      ),
    ).toStrictEqual([
      { analytics: { holdId: job.holdId }, chapterId: chapterIds[0], guestId: null },
    ]);

    const holds = await db.query.brandHolds.findMany({ where: { organizationId } });
    const lessonHolds = holds.filter(({ id }) => id !== job.holdId).map(({ id }) => id);
    const writings = listWritings();

    expect(writings.map(({ lessonId }) => lessonId).toSorted()).toStrictEqual(lessonIds.toSorted());

    expect(writings).toHaveLength(lessonHolds.length);
    expect(new Set(writings.map(({ payer }) => payer.holdId))).toStrictEqual(new Set(lessonHolds));

    expect(holds.every(({ settledAt }) => settledAt !== null)).toBe(true);
    await expect(getBillPeriod(organizationId)).resolves.toMatchObject({ reservedMicros: 0n });
  });

  it("writes one of ours once when two companies give it in the same second, on one bill, and both have it", async () => {
    const { courseId, lessonIds } = await makeCourse({
      chapters: [["Formulas"]],
      contentStatus: "pending",
      organizationId: null,
    });

    const given = await Promise.all([
      giveOurs({ courseId, lessonIds }),
      giveOurs({ courseId, lessonIds }),
    ]);

    // The workflow's own token lets one run write a lesson, and tells the other which one that is.
    const writers: string[] = [];

    getStartMock().mockImplementation(async (_, args) => {
      const [{ payer }] = args as [Writing];
      const holdId = "holdId" in payer ? payer.holdId : null;

      if (writers.length > 0) {
        throw new HookConflictError("taken", "writing-run");
      }

      writers.push(holdId ?? "");

      await db.transaction((tx) =>
        chargeHold(tx, {
          holdId: holdId ?? "",
          kind: "ai",
          micros: 700,
          occurredAt: new Date(),
          sourceKey: randomUUID(),
        }),
      );

      await settleHold(holdId ?? "", { isMade: true });

      await db
        .update(tables.lessons)
        .set({ contentStatus: "completed" })
        .where(matching.lessons({ id: { in: [...lessonIds] } }));

      return { runId: "writing-run" } as never;
    });

    await Promise.all(given.map(({ job }) => teamsJobWorkflow(job)));

    const holds = await db.query.brandHolds.findMany({
      where: { organizationId: { in: given.map(({ organizationId }) => organizationId) } },
    });

    expect(writers).toHaveLength(1);

    expect(holds.map(({ settledAt }) => settledAt)).toStrictEqual([
      expect.any(Date),
      expect.any(Date),
    ]);

    expect(
      holds.map(({ settledMicros }) => settledMicros ?? 0).toSorted((a, b) => a - b),
    ).toStrictEqual([0, 700]);

    const months = await Promise.all(
      given.map(({ organizationId }) => getBillPeriod(organizationId)),
    );

    expect(months.map(({ reservedMicros }) => reservedMicros)).toStrictEqual([0n, 0n]);

    const editions = await db.query.teamsEditions.findMany({ where: { courseId } });

    expect(editions.map(({ readyAt }) => readyAt)).toStrictEqual([
      expect.any(Date),
      expect.any(Date),
    ]);
  });

  it("costs a course's plan once its lessons are named, whatever becomes of them", async () => {
    const { job, organizationId } = await askedCourse("company");
    await spendOn(job.holdId ?? "", 60_000);

    getStartMock().mockImplementation(async (_, args) => {
      const [{ payer }] = args as [Partial<Writing>];
      await (payer?.holdId && spendOn(payer.holdId, 500_000));
      return { runId: "a-run" } as never;
    });

    await teamsJobWorkflow(job);

    expect(listWritings()).not.toHaveLength(0);

    await expect(listCharges(organizationId)).resolves.toMatchObject([
      { amountMicros: 60_000n, work: "newLesson" },
    ]);
  });

  it("costs nothing for a look that failed, and each one that worked once", async () => {
    const { job, owe, readTraining } = await changedCourse();
    const { organizationId } = job.payer;
    mockReading();

    vi.mocked(placeDocumentPoints).mockImplementation(async ({ analytics }) => {
      await spendOn(analytics?.holdId ?? "", 30_000);
      return taught();
    });

    vi.mocked(readDocumentPoints).mockImplementationOnce(async ({ analytics }) => {
      await spendOn(analytics?.holdId ?? "", 20_000);
      throw new Error("Both models are down");
    });

    await expect(teamsJobWorkflow(job)).rejects.toThrow("Both models are down");
    await expect(listCharges(organizationId)).resolves.toStrictEqual([]);

    await owe("reading");
    const requestId = randomUUID();
    const course = await findPointCourse(job.courseId);
    const held = await holdReading({ ...foundRow(course), requestId });

    await teamsJobWorkflow({
      ...job,
      holdId: held.status === "held" ? held.holdId : null,
      requestId,
    });

    await expect(readTraining()).resolves.toMatchObject({ owed: { check: null, reading: null } });
    await expect(listCharges(organizationId)).resolves.toMatchObject([{ amountMicros: 30_000n }]);
  });

  it("costs nothing when somebody settled every rule while it was looked for, and no page had changed", async () => {
    const { job, owe, readTraining, trainingId } = await changedCourse();
    const { organizationId } = job.payer;
    mockReading();
    vi.mocked(placeDocumentPoints).mockResolvedValue(taught());
    await teamsJobWorkflow({ ...job, holdId: null });
    vi.mocked(readDocumentPoints).mockClear();
    await owe("reading");

    const { id: deciderId } = foundRow(
      await db
        .insert(tables.teamsPeople)
        .values({ email: "maya@finch.example", name: "Maya Torres", organizationId })
        .returning(),
    );

    vi.mocked(placeDocumentPoints).mockImplementation(async ({ analytics }) => {
      await spendOn(analytics?.holdId ?? "", 30_000);

      await db
        .update(tables.teamsPoints)
        .set({ settledById: deciderId, state: "companyPart" })
        .where(eq(tables.teamsPoints.trainingId, trainingId));

      return taught();
    });

    await teamsJobWorkflow(job);

    expect(readDocumentPoints).not.toHaveBeenCalled();
    await expect(readTraining()).resolves.toMatchObject({ states: ["companyPart"] });
    await expect(listCharges(organizationId)).resolves.toStrictEqual([]);
  });

  it("says a free course is nobody's bill, even when the company has a plan by then", async () => {
    const { job, lessonIds, organizationId } = await askedCourse("free");

    await teamsJobWorkflow(job);

    expect(listWritings().map(({ payer }) => payer)).toStrictEqual(
      lessonIds.map(() => ({ holdId: null })),
    );

    await expect(
      db.$count(tables.brandHolds, eq(tables.brandHolds.organizationId, organizationId)),
    ).resolves.toBe(0);
  });

  it("says a course in another language, a lesson for each of the first one's, on the company's bill", async () => {
    const { job, organizationId } = await askedLanguage();
    mockOutline();

    await teamsJobWorkflow(job);

    const lessons = await db.query.lessons.findMany({
      where: { homeChapter: { homeCourseId: job.courseId } },
    });

    expect(lessons.map(({ title }) => title).toSorted()).toStrictEqual([
      "es Say no and still help",
      "es The day decides",
    ]);

    expect(new Set(listWritings().map(({ lessonId }) => lessonId))).toStrictEqual(
      new Set(lessons.map(({ id }) => id)),
    );

    expect(listWritings().every(({ payer }) => payer.holdId !== null)).toBe(true);
    expect(placeDocumentPoints).not.toHaveBeenCalled();
    await expect(getBillPeriod(organizationId)).resolves.toMatchObject({ reservedMicros: 0n });
  });

  it("costs nothing for the names of a language that was put away meanwhile", async () => {
    const { job, organizationId } = await askedLanguage();
    mockOutline();
    const name = foundRow(vi.mocked(translateCourseOutline).getMockImplementation());

    vi.mocked(translateCourseOutline).mockImplementation(async (input) => {
      await spendOn(input.analytics?.holdId ?? "", 60_000);

      await db
        .update(tables.courses)
        .set({ archivedAt: new Date() })
        .where(eq(tables.courses.id, job.courseId));

      return name(input);
    });

    await teamsJobWorkflow(job);

    expect(listWritings()).toStrictEqual([]);
    await expect(listCharges(organizationId)).resolves.toStrictEqual([]);
  });

  it("leaves a language to whoever wrote the rest of it while it waited for room", async () => {
    const { job, organizationId, trainingId } = await askedLanguage({ limit: 1.5 });
    mockOutline();

    await db
      .insert(tables.teamsPoints)
      .values({
        key: "rule",
        organizationId,
        state: "taught",
        textHash: "",
        trainingId,
        words: TYPED,
      });

    vi.mocked(sleep).mockImplementation(async () => {
      await db
        .update(tables.lessons)
        .set({ contentStatus: "completed" })
        .where(matching.lessons({ homeChapter: { homeCourseId: job.courseId } }));
    });

    await teamsJobWorkflow(job);

    expect(listWritings()).toHaveLength(1);
    // Whoever wrote the rest looked for lost rules already.
    expect(placeDocumentPoints).not.toHaveBeenCalled();
  });

  it("reads a changed document, then looks at its course until nothing changed meanwhile", async () => {
    const { correct, job, readTraining } = await changedCourse();
    mockReading();

    vi.mocked(placeDocumentPoints).mockImplementationOnce(async () => {
      // The model is reading what the lesson said before.
      await correct();
      return taught();
    });

    vi.mocked(placeDocumentPoints).mockResolvedValue(taught());

    await teamsJobWorkflow(job);

    expect(readDocumentPoints).toHaveBeenCalledOnce();
    expect(placeDocumentPoints).toHaveBeenCalledTimes(2);

    await expect(readTraining()).resolves.toStrictEqual({
      going: [],
      owed: { check: null, reading: null },
      states: ["taught"],
    });
  });

  it("keeps no course closed for what no model can read or judge", async () => {
    const { job, owe, readTraining, trainingId } = await changedCourse();
    const { organizationId } = job.payer;

    await db
      .insert(tables.teamsPoints)
      .values({
        key: "rule",
        organizationId,
        state: "taught",
        textHash: "",
        trainingId,
        words: TYPED,
      });

    vi.mocked(readDocumentPoints).mockRejectedValue(new UnusableOutputError("Refused"));
    vi.mocked(placeDocumentPoints).mockRejectedValue(new UnusableOutputError("Refused"));

    await teamsJobWorkflow(job);

    // What nobody read is a rule in its own words. An earlier look saw the other one taught, and nobody knows
    // whether it still is. A person says what to do with both.
    await expect(readTraining()).resolves.toStrictEqual({
      going: [],
      owed: { check: null, reading: null },
      states: ["open", "open"],
    });

    await owe("check");
    vi.mocked(placeDocumentPoints).mockRejectedValue(new Error("Both models are down"));

    await expect(teamsJobWorkflow(job)).rejects.toThrow("Both models are down");

    await expect(readTraining()).resolves.toMatchObject({
      going: [],
      owed: { check: expect.any(String) },
    });
  });

  it("runs each ask to stop or to finish what's given, and a course that's paid for once", async () => {
    const [assignmentId, organizationId] = [randomUUID(), randomUUID()];
    const giving = { assignmentId, job: "giveToAll" as const, organizationId };
    const { job } = await askedCourse("company");

    for (const asked of [giving, { job: "finishWaiting" as const, organizationId }, job]) {
      // oxlint-disable-next-line no-await-in-loop -- One ask after another.
      await startTeamsJob(asked, "row:0");
      // oxlint-disable-next-line no-await-in-loop -- The first one's run is still going.
      await startTeamsJob(asked, "row:1");
    }

    const tokens = getStartMock().mock.calls.map((call) => {
      const { hook } = call[2] as { hook: { token: string } };
      return hook.token;
    });

    // The same token is one run, whoever asks again.
    expect(new Set(tokens).size).toBe(5);
    expect(getTeamsJobTurn({ ...giving, isRedated: true })).toBe(getTeamsJobTurn(giving));
  });

  it.each([
    ["couldn't be named", () => everyRunEnds("failed")],
    [
      "went with a course put away meanwhile",
      () => everyRunEnds("completed", { named: "missing" }),
    ],
  ])("writes nothing when its lessons %s, and its plan costs nothing", async (_, end) => {
    const { job, organizationId } = await askedCourse("company");
    await spendOn(job.holdId ?? "", 60_000);
    end();

    await teamsJobWorkflow(job);

    expect(listWritings()).toStrictEqual([]);
    await expect(listCharges(organizationId)).resolves.toStrictEqual([]);
    await expect(getBillPeriod(organizationId)).resolves.toMatchObject({ reservedMicros: 0n });
  });

  it("leaves a course to be asked for again when what the company gave couldn't be read", async () => {
    const { job, organizationId } = await askedCourse("company");

    const readGoing = async () => {
      const { brief } = foundRow(
        await db.query.teamsTrainings.findFirst({ where: { organizationId } }),
      );

      return readBrief(brief);
    };

    const brief = await readGoing();

    await db
      .update(tables.teamsTrainings)
      .set({ brief: toBrief({ ...brief, words: "Only the driver says yes." }) })
      .where(eq(tables.teamsTrainings.organizationId, organizationId));

    vi.mocked(readDocumentPoints).mockRejectedValue(new Error("Both models are down"));

    await expect(teamsJobWorkflow(job)).rejects.toThrow("Both models are down");

    expect(brief.going).toMatchObject([{ by: job.requestId, work: job.courseId }]);
    await expect(readGoing()).resolves.toMatchObject({ going: [] });
    await expect(getBillPeriod(organizationId)).resolves.toMatchObject({ reservedMicros: 0n });
  });
});
