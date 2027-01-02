import { randomUUID } from "node:crypto";
import { type BriefedLesson, briefLesson } from "@zoonk/ai/tasks/drawn-lesson/lesson-brief";
import { tables } from "@zoonk/db";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { taskResult } from "@zoonk/testing/task-result";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { planBriefedLesson } from "../../library/curriculum/plan-lesson";
import { makeCourse } from "../_test-utils/teams-courses";
import { makeTeamsWorld } from "../_test-utils/teams-world";
import type * as LessonBrief from "@zoonk/ai/tasks/drawn-lesson/lesson-brief";

vi.mock("@zoonk/ai/tasks/drawn-lesson/lesson-brief", async (importOriginal) => ({
  ...(await importOriginal<typeof LessonBrief>()),
  briefLesson: vi.fn(),
}));

const RULE = "Above $2,000, a lead has to agree.";

const LESSON: BriefedLesson = {
  canDo: "Decide who agrees to a refund",
  description: "The amount decides who agrees.",
  facts: [RULE],
  goal: "Know when to ask a lead",
  learner: "Answers customers at the counter",
  practice: { does: "Decides who agrees", tool: null },
  skills: [
    {
      description: "The amount decides.",
      example: "$2,500",
      hard: false,
      name: "Decide who agrees",
      topic: "Refunds",
      useCase: "At the counter",
    },
  ],
  title: "Who agrees to a refund",
};

function plan(lessonId = "") {
  return planBriefedLesson({ lessonId, workflowRunId: randomUUID() });
}

describe("how a company's lesson is planned", () => {
  beforeEach(() => {
    vi.mocked(briefLesson).mockResolvedValue(taskResult({ lessons: [LESSON], made: "drawing" }));
  });

  it("starts from one idea that holds the rules it was given, whole", async () => {
    const { db, draft } = await makeTeamsWorld();
    const { lessonId, trainingId } = draft;

    await db
      .insert(tables.teamsPoints)
      .values({
        key: randomUUID(),
        lessonId,
        state: "open",
        textHash: "policy",
        trainingId,
        words: RULE,
      });

    await expect(plan(lessonId)).resolves.toMatchObject({
      specs: [{ brief: { facts: [RULE] }, screens: [] }],
      status: "planned",
    });

    expect(vi.mocked(briefLesson).mock.lastCall?.[0]).toMatchObject({
      lessonDescription: expect.stringContaining(RULE),
      libraryInput: false,
      team: expect.any(String),
    });
  });

  it("goes screen by screen for a company with a page, which changes its lessons line by line", async () => {
    const { id: organizationId } = await organizationFixture();
    const { lessonIds } = await makeCourse({ organizationId });

    await expect(plan(lessonIds[0])).resolves.toBeNull();
  });
});
