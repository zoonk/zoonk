import { randomUUID } from "node:crypto";
import { writeAcademyLessons } from "@zoonk/ai/tasks/brands/write-academy-lessons";
import { db, foundRow, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { describe, expect, it, vi } from "vitest";
import { getRun } from "workflow/api";
import { taskResult } from "../../_test-utils/recorded-outputs";
import { startAnswer } from "./start-answer";

vi.mock("@zoonk/ai/tasks/brands/write-academy-lessons", () => ({ writeAcademyLessons: vi.fn() }));

const PROMISED = ["Oil a clean chain", "Hear a worn chain", "Swap the chain"];

/** A course on a company's page that two people have just started. */
async function startedCourse() {
  const { organization, product } = await brandSiteFixture();
  const organizationId = organization.id;

  const shelf = foundRow(
    await db.insert(tables.academyShelves).values({ organizationId, position: 0 }).returning(),
  );

  const course = foundRow(
    await db
      .insert(tables.courses)
      .values({
        language: "en",
        normalizedTitle: "stop your chain from skipping",
        organizationId,
        outlineStatus: "pending",
        slug: `chain-${randomUUID()}`,
        title: "Stop your chain from skipping",
      })
      .returning(),
  );

  await db
    .insert(tables.academyCourses)
    .values({
      courseId: course.id,
      kind: "idea",
      language: "en",
      line: "A dirty chain wears out twice as fast.",
      plan: PROMISED.map((title) => ({ does: null, title })),
      position: 0,
      productId: product.id,
      shelfId: shelf.id,
    });

  return course;
}

async function listLessons(courseId: string) {
  const rows = await db.query.chapterLessons.findMany({
    orderBy: { position: "asc" },
    where: { chapter: { homeCourseId: courseId } },
    with: { lesson: true },
  });

  return rows.map(({ lesson }) => lesson.title);
}

describe("starting a course on a company's page", () => {
  it("names its lessons once for everyone who starts it at the same time, as the page lists them", async () => {
    vi.mocked(writeAcademyLessons).mockImplementation(async ({ lessons, title }) =>
      taskResult({
        description: "Ride without a skip.",
        lessons: lessons.map((lesson) => ({
          canDo: lesson.title,
          description: `${lesson.title}.`,
          estimatedMinutes: 3,
          skills: [lesson.title],
          title: lesson.title,
        })),
        objectives: ["Ride without a skip"],
        skillKeys: [],
        title,
        tools: [],
      }),
    );

    const { id } = await startedCourse();
    const target = { id, kind: "academy" } as const;
    const runs = await Promise.all([startAnswer({ target }), startAnswer({ target })]);

    expect(new Set(runs).size).toBe(1);

    await getRun(runs[0] ?? "").returnValue;

    await expect(listLessons(id)).resolves.toStrictEqual(PROMISED);

    // Whoever starts it later finds it written.
    const later = await startAnswer({ target });
    await getRun(later).returnValue;

    await expect(listLessons(id)).resolves.toStrictEqual(PROMISED);

    expect(writeAcademyLessons).toHaveBeenCalledOnce();

    await expect(db.query.courses.findFirst({ where: { id } })).resolves.toMatchObject({
      outlineStatus: "completed",
      title: "Stop your chain from skipping",
    });
  });
});
