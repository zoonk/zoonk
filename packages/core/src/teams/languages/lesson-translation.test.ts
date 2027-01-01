import { randomUUID } from "node:crypto";
import { translateDrawnLesson } from "@zoonk/ai/tasks/drawn-lesson/translate-drawn-lesson";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { lessonSkillFixture } from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { taskResult } from "@zoonk/testing/task-result";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { drawLessonFixture } from "../../library/drawings/_test-utils/drawn-lesson";
import { fakeStage } from "../../library/drawings/_test-utils/fake-stage";
import { drawingOfScreens } from "../../library/drawings/drawing-of-screens";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { makeTeamsWorld } from "../_test-utils/teams-world";
import { findTeachableCourse } from "../trainings/find-teachable-course";
import { planTranslation, saveTranslation, translateLesson } from "./lesson-translation";

vi.mock("../../library/drawings/page/open-stage", () => ({
  withStage: (_load: unknown, work: (stage: typeof fakeStage) => unknown) => work(fakeStage),
}));

vi.mock("@zoonk/ai/tasks/drawn-lesson/translate-drawn-lesson", () => ({
  translateDrawnLesson: vi.fn(),
}));

const BRIEF = {
  facts: ["It falls where it was."],
  goal: "Tell where it falls",
  learner: "Drops things",
  made: "drawing",
  practice: { does: "Drops it", tool: null },
};

const SKILL = {
  description: "It falls straight down.",
  example: "A ball",
  hard: false,
  name: "Drop a ball",
  topic: "Falling",
  useCase: "At home",
};

async function readDrawn(lessonId: string) {
  const steps = await db.query.steps.findMany({ where: { lessonId, ...CURRENT_STEPS } });
  return { drawingId: drawingOfScreens(steps), said: JSON.stringify(steps) };
}

/** A company's lesson on a drawing, and the same one in Spanish that nobody wrote yet. */
async function drawnPair() {
  const { db: client, draft, organizationId } = await makeTeamsWorld();
  const { lessonId } = draft;
  await drawLessonFixture(foundRow(await db.query.lessons.findFirst({ where: { id: lessonId } })));

  await db
    .update(tables.lessons)
    .set({
      spec: {
        brief: BRIEF,
        canDo: "",
        description: "",
        estimatedMinutes: 5,
        screens: [],
        skills: [SKILL],
        title: "",
      },
    })
    .where(eq(tables.lessons.id, lessonId));

  const { courseId } = foundRow(
    await client.query.teamsEditions.findFirst({ where: { id: draft.spanishId } }),
  );

  const course = await findTeachableCourse(db, { courseId, organizationId });
  const { id: spanishId } = foundRow(course?.lessons[0]);
  const workflowRunId = randomUUID();
  const skill = await skillFixture({ language: "es", organizationId, visibility: "private" });
  await lessonSkillFixture({ lessonId: spanishId, skillId: skill.id });

  await db
    .update(tables.lessons)
    .set({ contentRunId: workflowRunId, contentStatus: "running", title: "Caer" })
    .where(eq(tables.lessons.id, spanishId));

  return { lessonId, spanishId, workflowRunId };
}

describe("a drawn lesson in another language", () => {
  beforeEach(() => {
    vi.mocked(translateDrawnLesson).mockImplementation(async ({ drawing, lines }) =>
      taskResult({
        drawing: drawing.map(({ text }) => `es ${text}`),
        lines: lines.map((text) => `es ${text}`),
      }),
    );
  });

  it("keeps the first one's plan and drawing, and says every line of it", async () => {
    const { lessonId, spanishId, workflowRunId } = await drawnPair();
    const first = await readDrawn(lessonId);
    const plan = foundRow(await planTranslation(spanishId));

    expect(plan).toMatchObject({ brief: BRIEF, title: "Caer" });

    await db
      .update(tables.lessons)
      .set({ spec: { ...plan, skills: [SKILL] } })
      .where(eq(tables.lessons.id, spanishId));

    const translated = foundRow(await translateLesson({ lessonId: spanishId, workflowRunId }));

    expect(translated.problems).toStrictEqual([]);
    expect(vi.mocked(translateDrawnLesson).mock.lastCall?.[0]).toMatchObject({ language: "es" });

    await expect(
      saveTranslation({ lessonId: spanishId, translated, workflowRunId }),
    ).resolves.not.toBeNull();

    const other = await readDrawn(spanishId);

    expect(other.said).toContain("es It fell on the right.");
    expect(other.said).not.toContain('"It fell on the right."');
    expect(other.drawingId).not.toBeNull();
    expect(other.drawingId).not.toBe(first.drawingId);
    await expect(readDrawn(lessonId)).resolves.toStrictEqual(first);
  });

  it("is planned like any other when the first one isn't on a drawing", async () => {
    const { lessonId, spanishId, workflowRunId } = await drawnPair();
    await db.delete(tables.steps).where(eq(tables.steps.lessonId, lessonId));

    await expect(planTranslation(spanishId)).resolves.toBeNull();
    await expect(translateLesson({ lessonId: spanishId, workflowRunId })).resolves.toBeNull();
  });
});
