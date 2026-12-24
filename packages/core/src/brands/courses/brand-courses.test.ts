import { randomUUID } from "node:crypto";
import { found, prisma } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { describe, expect, it } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { companyWorld } from "../../_test-utils/company-world";
import { exportCourse } from "./export-course";
import { getBrandCourse } from "./get-brand-course";
import { getBrandLesson } from "./get-brand-lesson";
import { listBrandCourses } from "./list-brand-courses";

describe("a company's courses as its team edits them", () => {
  it("exports a course with its questions and right answers, to its own team alone", async () => {
    const [world, mine] = await Promise.all([companyWorld(), brandSiteFixture()]);
    const own = { courseId: world.courseId, organizationId: world.organizationId };

    // The lessons stay the company's when it stops paying, those for its team alone included.
    await Promise.all([
      prisma.orm.public.Subscription.where({ referenceId: world.organizationId }).deleteAndCount(),
      found(
        prisma.orm.public.Course.where({ id: world.courseId }).updateAll({ visibility: "private" }),
      ),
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

    await found(
      prisma.orm.public.Course.where({ id: world.courseId }).updateAll({ userId: world.owner.id }),
    );

    await expect(exportCourse(own)).resolves.toStrictEqual({ status: "notFound" });

    await signInAs(mine.owner);

    await expect(exportCourse(own)).resolves.toStrictEqual({ status: "notFound" });

    await expect(
      exportCourse({ courseId: world.courseId, organizationId: mine.organization.id }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });

  it("answers another company's course and lesson like ones that don't exist", async () => {
    const [world, mine] = await Promise.all([companyWorld(), brandSiteFixture()]);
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
  });
});
