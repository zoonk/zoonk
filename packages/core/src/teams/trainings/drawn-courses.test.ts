import { db, eq, foundRow, tables } from "@zoonk/db";
import { describe, expect, it, vi } from "vitest";
import { drawLessonFixture } from "../../library/drawings/_test-utils/drawn-lesson";
import { fakeStage } from "../../library/drawings/_test-utils/fake-stage";
import { loadLessonDrawing } from "../../library/drawings/load-lesson-drawing";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { makeCourse } from "../_test-utils/teams-courses";
import { makeTeamsWorld } from "../_test-utils/teams-world";
import { openWaitingLessons, publishWaitingLesson } from "../writing/waiting-lessons";
import { copyCourse } from "./copy-course";
import { readLessonTexts } from "./points/lesson-text";

vi.mock("../../library/drawings/page/open-stage", () => ({
  withStage: (_load: unknown, work: (stage: typeof fakeStage) => unknown) => work(fakeStage),
}));

async function draw(lessonId: string) {
  return drawLessonFixture(foundRow(await db.query.lessons.findFirst({ where: { id: lessonId } })));
}

async function openDrawing(lessonId: string) {
  return loadLessonDrawing(
    await db.query.steps.findMany({ where: { lessonId, ...CURRENT_STEPS } }),
  );
}

async function drawnCourse() {
  const { organizationId } = await makeTeamsWorld();
  const { courseId, lessonIds } = await makeCourse({ organizationId });
  const [lessonId = ""] = lessonIds;
  return { courseId, lessonId, organizationId };
}

describe("a course whose lessons are on a drawing", () => {
  it("keeps the drawing of a new version when somebody says yes to it", async () => {
    const { lessonId, organizationId } = await drawnCourse();

    const [id = ""] = await db.transaction((tx) =>
      openWaitingLessons(tx, { lessonIds: [lessonId], organizationId }),
    );

    const { drawingId } = await draw(id);
    await db.transaction((tx) => publishWaitingLesson(tx, { id, lessonId }));

    await expect(openDrawing(lessonId)).resolves.toMatchObject({ id: drawingId });
  });

  it("has drawings of its own when it's a copy, whatever becomes of the first ones", async () => {
    const { courseId, lessonId } = await drawnCourse();
    const { drawingId } = await draw(lessonId);
    const other = await makeTeamsWorld();

    const copy = await db.transaction((tx) =>
      copyCourse(tx, { courseId, organizationId: other.organizationId }),
    );

    await db.delete(tables.lessonDrawings).where(eq(tables.lessonDrawings.id, drawingId));

    const drawings = await Promise.all(
      [...(copy?.lessonIds.values() ?? [])].map((id) => openDrawing(id)),
    );

    expect(drawings.filter(Boolean)).toHaveLength(1);
  });

  it("is read for its rules with what a try calls wrong told apart, and no id", async () => {
    const { lessonId } = await drawnCourse();
    const { drawingId } = await draw(lessonId);
    const [{ text } = { text: "" }] = await readLessonTexts(db, [lessonId]);

    expect(text).toContain("✓ Right\nIt fell on the right.\n✗ Left\nThat's the left.");
    expect(text).not.toContain(drawingId);
  });
});
