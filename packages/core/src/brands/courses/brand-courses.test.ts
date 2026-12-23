import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { describe, expect, it, vi } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { companyWorld } from "../../_test-utils/company-world";
import { publishBrandChanges, undoBrandChanges } from "../changes/publish-brand-changes";
import { exportCourse } from "./export-course";
import { getBrandCourse } from "./get-brand-course";
import { getBrandLesson } from "./get-brand-lesson";
import { listBrandCourses } from "./list-brand-courses";
import { publishLessonEdits } from "./publish-lesson-edits";

vi.mock("../changes/publish-brand-changes", async (load) => {
  const real = await load<typeof import("../changes/publish-brand-changes")>();
  return { ...real, publishBrandChanges: vi.fn(real.publishBrandChanges) };
});

async function readLesson(world: { lessonId: string; organizationId: string }) {
  const answer = await getBrandLesson(world);

  if (answer.status !== "ready") {
    throw new Error(`Expected the lesson, got ${answer.status}`);
  }

  return answer.lesson;
}

async function findFirstLine(world: { lessonId: string; organizationId: string }) {
  const { screens } = await readLesson(world);

  const line = screens
    .flatMap((screen) => screen.texts.map((text) => ({ ...text, screenId: screen.id })))
    .find((text) => text.canEdit);

  if (!line) {
    throw new Error("Expected a line someone can edit");
  }

  return line;
}

describe("a company's courses as its team edits them", () => {
  it("replaces a line for learners, and undoes it", async () => {
    const world = await companyWorld();
    await signInAs(world.owner);
    const { path, screenId, text: was } = await findFirstLine(world);
    const edit = { path, screenId, text: "Send the first reminder today.", was };
    const input = { edits: [edit], lessonId: world.lessonId };

    await expect(
      publishLessonEdits({ input, organizationId: world.organizationId }),
    ).resolves.toMatchObject({ status: "published" });

    const edited = await readLesson(world);

    await expect(findFirstLine(world)).resolves.toMatchObject({ text: edit.text });

    expect(edited.history).toMatchObject([{ lines: [{ after: edit.text, before: was }] }]);

    // Someone else's tab still shows the old line: their edit must not write over the new one.
    await expect(
      publishLessonEdits({
        input: { ...input, edits: [{ ...edit, text: "An older idea." }] },
        organizationId: world.organizationId,
      }),
    ).resolves.toStrictEqual({ status: "changed" });

    await undoBrandChanges({
      input: { fixId: edited.history[0]?.id ?? "" },
      organizationId: world.organizationId,
    });

    await expect(findFirstLine(world)).resolves.toMatchObject({ text: was });

    const undone = await readLesson(world);

    expect(undone.history).toContainEqual(
      expect.objectContaining({ id: edited.history[0]?.id, undone: true }),
    );
  });

  it("keeps a colleague's line saved while an older one is on its way", async () => {
    const world = await companyWorld();
    await signInAs(world.owner);
    const { lessonId, organizationId } = world;
    const { path, screenId, text: was } = await findFirstLine(world);

    const save = (text: string) =>
      publishLessonEdits({
        input: { edits: [{ path, screenId, text, was }], lessonId },
        organizationId,
      });

    const publish = vi.mocked(publishBrandChanges).getMockImplementation();

    vi.mocked(publishBrandChanges).mockImplementationOnce(async (change) => {
      await expect(save("The colleague's line.")).resolves.toMatchObject({ status: "published" });
      return publish?.(change) ?? { message: "No publisher", status: "invalid" };
    });

    await expect(save("The older line.")).resolves.toStrictEqual({ status: "changed" });
    await expect(findFirstLine(world)).resolves.toMatchObject({ text: "The colleague's line." });
  });

  it("exports a course with its questions and right answers, to its own team alone", async () => {
    const [world, mine] = await Promise.all([companyWorld(), brandSiteFixture()]);
    const own = { courseId: world.courseId, organizationId: world.organizationId };

    // The lessons stay the company's when it stops paying, those for its team alone included.
    await Promise.all([
      prisma.subscription.deleteMany({ where: { referenceId: world.organizationId } }),
      prisma.course.update({ data: { visibility: "private" }, where: { id: world.courseId } }),
    ]);

    await signInAs(world.owner);
    const exported = await exportCourse(own);

    const lines =
      exported.status === "ready"
        ? exported.course.chapters
            .flatMap((chapter) => chapter.lessons)
            .flatMap((lesson) => lesson.screens)
            .flatMap((screen) => screen.lines)
        : [];

    expect(lines.some((line) => line.role === "answer" && line.isRight)).toBe(true);
    expect(lines.some((line) => line.role === "answer" && !line.isRight)).toBe(true);
    expect(lines.some((line) => line.role === "text")).toBe(true);

    await prisma.course.update({ data: { userId: world.owner.id }, where: { id: world.courseId } });

    await expect(exportCourse(own)).resolves.toStrictEqual({ status: "notFound" });

    await signInAs(mine.owner);

    await expect(exportCourse(own)).resolves.toStrictEqual({ status: "notFound" });

    await expect(
      exportCourse({ courseId: world.courseId, organizationId: mine.organization.id }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });

  it("answers another company's course and lesson like ones that don't exist", async () => {
    const [world, mine] = await Promise.all([companyWorld(), brandSiteFixture()]);
    await signInAs(world.owner);
    const { path, screenId, text: was } = await findFirstLine(world);
    await signInAs(mine.owner);

    const inMine = { organizationId: mine.organization.id };
    const inTheirs = { organizationId: world.organizationId };

    const lists = JSON.stringify(await listBrandCourses(inMine));

    expect(lists).toContain(mine.answer.course.id);
    expect(lists).not.toContain(world.courseId);

    const answers = await Promise.all([
      getBrandCourse({ ...inMine, courseId: world.courseId }),
      getBrandCourse({ ...inMine, courseId: randomUUID() }),
      getBrandLesson({ ...inMine, lessonId: world.lessonId }),
      getBrandLesson({ ...inTheirs, lessonId: world.lessonId }),
      getBrandCourse({ ...inTheirs, courseId: world.courseId }),
      listBrandCourses(inTheirs),
    ]);

    expect(new Set(answers.map((answer) => answer.status))).toStrictEqual(new Set(["notFound"]));

    await expect(
      publishLessonEdits({
        ...inTheirs,
        input: { edits: [{ path, screenId, text: "Theirs now.", was }], lessonId: world.lessonId },
      }),
    ).resolves.not.toMatchObject({ status: "published" });
  });
});
