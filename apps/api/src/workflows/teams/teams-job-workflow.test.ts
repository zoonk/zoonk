import { randomUUID } from "node:crypto";
import { placeHolds } from "@zoonk/core/brands/billing/holds";
import { type WritingPayer } from "@zoonk/core/teams/jobs";
import { prisma } from "@zoonk/db";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getRun } from "workflow/api";
import { getBillPeriod } from "../../../../../packages/core/src/_test-utils/company-learner";
import { payingTeam } from "../../../../../packages/core/src/teams/_test-utils/paying-team";
import { makeCourse } from "../../../../../packages/core/src/teams/_test-utils/teams-courses";
import { createTraining } from "../../../../../packages/core/src/teams/trainings/create-training";
import { getStartMock } from "../_test-utils/start-mock";
import { type LessonPayer } from "../brands/pay-lesson";
import { answerProblemWorkflow } from "../brands/problems/answer-problem-workflow";
import { lessonContentWorkflow } from "../lessons/lesson-content-workflow";
import { teamsJobWorkflow } from "./teams-job-workflow";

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

  it("says a free course is nobody's bill, even when the company has a plan by then", async () => {
    const { job, lessonIds, organizationId } = await askedCourse("free");

    await teamsJobWorkflow(job);

    expect(listWritings().map(({ payer }) => payer)).toStrictEqual(
      lessonIds.map(() => ({ holdId: null })),
    );

    await expect(prisma.brandHold.count({ where: { organizationId } })).resolves.toBe(0);
  });

  it("writes nothing when its lessons couldn't be named", async () => {
    const { job, organizationId } = await askedCourse("company");
    everyRunEnds("failed");

    await teamsJobWorkflow(job);

    expect(listWritings()).toStrictEqual([]);
    await expect(getBillPeriod(organizationId)).resolves.toMatchObject({ reservedMicros: 0n });
  });
});
