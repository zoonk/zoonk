import { randomUUID } from "node:crypto";
import { placeDocumentPoints } from "@zoonk/ai/tasks/teams/place-document-points";
import { readDocumentPoints } from "@zoonk/ai/tasks/teams/read-document-points";
import { translateCourseOutline } from "@zoonk/ai/tasks/teams/translate-course-outline";
import { placeHolds } from "@zoonk/core/brands/billing/holds";
import { type TeamsJob, type WritingPayer, getTeamsJobTurn } from "@zoonk/core/teams/jobs";
import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getRun } from "workflow/api";
import { HookConflictError } from "workflow/errors";
import { getBillPeriod } from "../../../../../packages/core/src/_test-utils/company-learner";
import { chargeHold } from "../../../../../packages/core/src/brands/billing/charges";
import { payingTeam } from "../../../../../packages/core/src/teams/_test-utils/paying-team";
import { makeCourse } from "../../../../../packages/core/src/teams/_test-utils/teams-courses";
import { readBrief, toBrief } from "../../../../../packages/core/src/teams/trainings/brief";
import { createTraining } from "../../../../../packages/core/src/teams/trainings/create-training";
import { openWork } from "../../../../../packages/core/src/teams/writing/course-work";
import { requestWriting } from "../../../../../packages/core/src/teams/writing/request-writing";
import { getStartMock } from "../_test-utils/start-mock";
import { type LessonPayer } from "../brands/pay-lesson";
import { answerProblemWorkflow } from "../brands/problems/answer-problem-workflow";
import { lessonContentWorkflow } from "../lessons/lesson-content-workflow";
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

function everyRunEnds(status: "completed" | "failed"): void {
  vi.mocked(getRun).mockReturnValue({
    exists: Promise.resolve(true),
    status: Promise.resolve(status),
  } as unknown as ReturnType<typeof getRun>);
}

async function askedCourse(kind: "company" | "free") {
  const { organizationId } = await payingTeam();
  const course = await makeCourse({ contentStatus: "pending", organizationId });

  await prisma.$transaction((tx) =>
    createTraining(tx, { course: { id: course.courseId }, organizationId, title: "Refunds" }),
  );

  const requestId = randomUUID();
  const { courseId } = course;
  await prisma.$transaction((tx) => openWork(tx, { by: requestId, courseId, organizationId }));

  const held =
    kind === "company"
      ? await prisma.$transaction((tx) =>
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

async function askedLanguage() {
  const { organizationId } = await payingTeam();

  const [first, spanish] = await Promise.all([
    makeCourse({ organizationId }),
    makeCourse({ chapters: [], language: "es", organizationId }),
  ]);

  const { id: trainingId } = await prisma.teamsTraining.create({
    data: { organizationId, state: "ready", title: "Refunds" },
  });

  for (const [courseId, language] of [
    [first.courseId, "en"],
    [spanish.courseId, "es"],
  ] as const) {
    // oxlint-disable-next-line no-await-in-loop -- The first one made is the training's own language.
    await prisma.teamsEdition.create({ data: { courseId, language, organizationId, trainingId } });
  }

  const requestId = randomUUID();

  const held = await prisma.$transaction((tx) =>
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
  };
}

async function giveOurs({ courseId, lessonIds }: { courseId: string; lessonIds: string[] }) {
  const [{ organizationId }, user] = await Promise.all([payingTeam(), userFixture()]);

  await prisma.$transaction(async (tx) => {
    await createTraining(tx, { course: { id: courseId }, organizationId, title: "Excel" });

    // Pressing it is the yes: one of ours is never a draft.
    await tx.teamsTraining.updateMany({ data: { state: "ready" }, where: { organizationId } });

    await requestWriting(tx, {
      lessons: lessonIds,
      payer: { kind: "company", organizationId },
      userId: user.id,
    });
  });

  const { input } = await prisma.followUp.findFirstOrThrow({
    where: { kind: "teams", userId: user.id },
  });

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
    const { job, lessonIds, organizationId } = await askedCourse("company");

    await teamsJobWorkflow(job);

    expect(findNaming()?.[1]).toStrictEqual([
      { analytics: { holdId: job.holdId }, target: { id: job.courseId, kind: "team" } },
    ]);

    const holds = await prisma.brandHold.findMany({ where: { organizationId } });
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

      await prisma.$transaction((tx) =>
        chargeHold(tx, {
          holdId: holdId ?? "",
          kind: "ai",
          micros: 700,
          occurredAt: new Date(),
          sourceKey: randomUUID(),
        }),
      );

      await prisma.lesson.updateMany({
        data: { contentStatus: "completed" },
        where: { id: { in: lessonIds } },
      });

      return { runId: "writing-run" } as never;
    });

    await Promise.all(given.map(({ job }) => teamsJobWorkflow(job)));

    const holds = await prisma.brandHold.findMany({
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

    const editions = await prisma.teamsEdition.findMany({ where: { courseId } });

    expect(editions.map(({ readyAt }) => readyAt)).toStrictEqual([
      expect.any(Date),
      expect.any(Date),
    ]);
  });

  it("says a free course is nobody's bill, even when the company has a plan by then", async () => {
    const { job, lessonIds, organizationId } = await askedCourse("free");

    await teamsJobWorkflow(job);

    expect(listWritings().map(({ payer }) => payer)).toStrictEqual(
      lessonIds.map(() => ({ holdId: null })),
    );

    await expect(prisma.brandHold.count({ where: { organizationId } })).resolves.toBe(0);
  });

  it("says a course in another language, a lesson for each of the first one's, on the company's bill", async () => {
    const { job, organizationId } = await askedLanguage();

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

    await teamsJobWorkflow(job);

    const lessons = await prisma.lesson.findMany({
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

  it("writes nothing when its lessons couldn't be named", async () => {
    const { job, organizationId } = await askedCourse("company");
    everyRunEnds("failed");

    await teamsJobWorkflow(job);

    expect(listWritings()).toStrictEqual([]);
    await expect(getBillPeriod(organizationId)).resolves.toMatchObject({ reservedMicros: 0n });
  });

  it("leaves a course to be asked for again when what the company gave couldn't be read", async () => {
    const { job, organizationId } = await askedCourse("company");

    const readGoing = async () => {
      const { brief } = await prisma.teamsTraining.findFirstOrThrow({ where: { organizationId } });
      return readBrief(brief);
    };

    const brief = await readGoing();

    await prisma.teamsTraining.updateMany({
      data: { brief: toBrief({ ...brief, words: "Only the driver says yes." }) },
      where: { organizationId },
    });

    vi.mocked(readDocumentPoints).mockRejectedValue(new Error("Both models are down"));

    await expect(teamsJobWorkflow(job)).rejects.toThrow("Both models are down");

    expect(brief.going).toMatchObject([{ by: job.requestId, work: job.courseId }]);
    await expect(readGoing()).resolves.toMatchObject({ going: [] });
    await expect(getBillPeriod(organizationId)).resolves.toMatchObject({ reservedMicros: 0n });
  });
});
