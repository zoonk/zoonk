import { randomUUID } from "node:crypto";
import { placeDocumentPoints } from "@zoonk/ai/tasks/teams/place-document-points";
import { translateCourseOutline } from "@zoonk/ai/tasks/teams/translate-course-outline";
import { placeHolds } from "@zoonk/core/brands/billing/holds";
import { type TeamsJob, type WritingPayer } from "@zoonk/core/teams/jobs";
import { prisma } from "@zoonk/db";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getRun } from "workflow/api";
import { HookConflictError } from "workflow/errors";
import { getBillPeriod } from "../../../../../packages/core/src/_test-utils/company-learner";
import { chargeHold } from "../../../../../packages/core/src/brands/billing/charges";
import { get } from "../../../../../packages/core/src/teams/_test-utils/ask-teams";
import {
  payingTeam,
  startPaying,
} from "../../../../../packages/core/src/teams/_test-utils/paying-team";
import { makeCourse } from "../../../../../packages/core/src/teams/_test-utils/teams-courses";
import {
  type TeamsWorld,
  makeTeamsWorld,
} from "../../../../../packages/core/src/teams/_test-utils/teams-world";
import { createTraining } from "../../../../../packages/core/src/teams/trainings/create-training";
import { takeLibraryCourse } from "../../../../../packages/core/src/teams/trainings/take-library-course";
import { getStartMock } from "../_test-utils/start-mock";
import { type LessonPayer } from "../brands/pay-lesson";
import { answerProblemWorkflow } from "../brands/problems/answer-problem-workflow";
import { lessonContentWorkflow } from "../lessons/lesson-content-workflow";
import { teamsJobWorkflow } from "./teams-job-workflow";

vi.mock("@zoonk/ai/tasks/teams/place-document-points", () => ({ placeDocumentPoints: vi.fn() }));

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

/** A course whose naming the company, or whoever else pays, has already set aside. */
async function askedCourse(kind: "company" | "free") {
  const { organizationId } = await payingTeam();
  const course = await makeCourse({ contentStatus: "pending", organizationId });

  await prisma.$transaction((tx) =>
    createTraining(tx, { course: { id: course.courseId }, organizationId, title: "Refunds" }),
  );

  const requestId = randomUUID();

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

/** A course of two lessons somebody said yes to, and one in Spanish that has none yet. */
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

async function payingWorld(): Promise<TeamsWorld> {
  const world = await makeTeamsWorld({ isPaid: false });
  await startPaying(world);
  return world;
}

/** The job a company's press left to do. */
async function findJob({ people }: TeamsWorld): Promise<TeamsJob> {
  const { input } = await prisma.followUp.findFirstOrThrow({
    where: { kind: "teams", userId: people.maya.userId },
  });

  return input as TeamsJob;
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
    const [worlds, course] = await Promise.all([
      Promise.all([payingWorld(), payingWorld()]),
      makeCourse({ chapters: [["Formulas"]], contentStatus: "pending", organizationId: null }),
    ]);

    const { chapterIds, courseId, lessonIds } = course;
    const sent = { chapterIds, courseId, title: "Excel" };

    const taken = await Promise.all(
      worlds.map((world) => get(world, { capability: takeLibraryCourse, sent })),
    );

    expect(taken.map(({ writing }) => writing)).toStrictEqual([1, 1]);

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

    const jobs = await Promise.all(worlds.map((world) => findJob(world)));
    await Promise.all(jobs.map((job) => teamsJobWorkflow(job)));

    const holds = await prisma.brandHold.findMany({
      where: { organizationId: { in: worlds.map(({ organizationId }) => organizationId) } },
    });

    expect(writers).toHaveLength(1);

    expect(holds.map(({ settledAt }) => settledAt)).toStrictEqual([
      expect.any(Date),
      expect.any(Date),
    ]);

    // What the one that wrote it cost is on its company's bill, and the other has nothing on theirs.
    expect(
      holds.map(({ settledMicros }) => settledMicros ?? 0).toSorted((a, b) => a - b),
    ).toStrictEqual([0, 700]);

    const months = await Promise.all(
      worlds.map(({ organizationId }) => getBillPeriod(organizationId)),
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
    // No rule to look for, so no model is asked about any.
    expect(placeDocumentPoints).not.toHaveBeenCalled();
    await expect(getBillPeriod(organizationId)).resolves.toMatchObject({ reservedMicros: 0n });
  });

  it("writes nothing when its lessons couldn't be named", async () => {
    const { job, organizationId } = await askedCourse("company");
    everyRunEnds("failed");

    await teamsJobWorkflow(job);

    expect(listWritings()).toStrictEqual([]);
    await expect(getBillPeriod(organizationId)).resolves.toMatchObject({ reservedMicros: 0n });
  });
});
