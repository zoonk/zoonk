import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { privateCourseFixture } from "@zoonk/testing/fixtures/library-courses";
import { type Page, expect, test } from "./fixtures";

type PrivateCourse = Awaited<ReturnType<typeof privateCourseFixture>>;

async function expectOwnerOnly({
  course: { chapters, course },
  owner,
  viewers,
}: {
  course: PrivateCourse;
  owner: Page;
  viewers: Page[];
}) {
  const path = `/start/course/${course.id}`;
  await owner.goto(path);

  await expect(owner.getByRole("heading", { name: "How much do you already know?" })).toBeVisible();
  await expect(owner.getByRole("main").getByText(course.title, { exact: true })).toBeVisible();
  await expect(owner).toHaveTitle(new RegExp(course.title, "u"));

  await Promise.all(
    viewers.map(async (viewer) => {
      await viewer.goto(path);

      await expect(
        viewer.getByRole("heading", { name: "The Trickster took this page." }),
      ).toBeVisible();

      await expect(viewer).not.toHaveTitle(new RegExp(course.title, "u"));
      expect(await viewer.content()).not.toContain(course.title);
      expect(await viewer.content()).not.toContain(chapters[0]!.title);

      await expect(
        viewer.getByRole("main").getByRole("button", { exact: true, name: "Continue" }),
      ).toHaveCount(0);
    }),
  );
}

test.describe("Private course start authorization", () => {
  test("keeps the start page and metadata owner-only, published or not", async ({
    authenticatedPage,
    noProgressUser,
    page,
    userWithoutProgress: owner,
  }) => {
    const courses = await Promise.all(
      [false, true].map((isPublished) =>
        privateCourseFixture({
          isPublished,
          ownerId: noProgressUser.id,
          title: `Private course ${randomUUID()}`,
        }),
      ),
    );

    for (const course of courses) {
      // oxlint-disable-next-line no-await-in-loop -- The same pages open one course at a time.
      await expectOwnerOnly({ course, owner, viewers: [authenticatedPage, page] });
    }

    await expect(
      prisma.goal.count({
        where: { primaryCourseId: { in: courses.map(({ course }) => course.id) } },
      }),
    ).resolves.toBe(0);
  });
});
