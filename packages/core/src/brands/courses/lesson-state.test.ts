import { db, eq, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { pageCourseFixture } from "@zoonk/testing/fixtures/page-lessons";
import { describe, expect, it } from "vitest";
import { type LessonDraft } from "../lesson-drafts/draft-contract";
import { readLessonStates } from "./_utils/read-lesson-states";
import { isReadyLesson } from "./lesson-state";

const picture = (pictureId: string | null): LessonDraft["screens"][number] => ({
  alt: "",
  frame: null,
  id: crypto.randomUUID(),
  link: null,
  pictureId,
  ring: null,
  shot: "The switch by the door",
  text: "Press the **Wall switch**.",
  type: "picture",
});

async function waitingCourse() {
  const { organization, product } = await brandSiteFixture();
  const organizationId = organization.id;

  const { course, lessons } = await pageCourseFixture({
    lessons: 4,
    organizationId,
    productId: product.id,
  });

  const ids = lessons.map(({ id }) => id);
  const [unwritten = "", ready = "", missing = "", written = ""] = ids;

  const toDraft = (screens: LessonDraft["screens"]): LessonDraft => ({
    action: { label: "Try it", url: "lamps.example" },
    cover: "picture",
    kind: "howTo",
    language: "en",
    problemId: null,
    productId: product.id,
    screens,
    title: "Turn it on",
  });

  await Promise.all([
    ...[unwritten, ready, missing].map((id) =>
      db.update(tables.lessons).set({ contentStatus: "pending" }).where(eq(tables.lessons.id, id)),
    ),
    db.insert(tables.brandLessonDrafts).values([
      {
        draft: toDraft([picture(crypto.randomUUID()), picture(crypto.randomUUID())]),
        lessonId: ready,
        organizationId,
      },
      {
        draft: toDraft([picture(crypto.randomUUID()), picture(null), picture(null)]),
        lessonId: missing,
        organizationId,
      },
    ]),
  ]);

  const place = (position: number | null) =>
    db
      .update(tables.academyCourses)
      .set({ position })
      .where(eq(tables.academyCourses.courseId, course.id));

  return {
    lessons: { missing, ready, unwritten, written },
    place,
    read: () => readLessonStates({ lessonIds: ids, organizationId }),
  };
}

describe(readLessonStates, () => {
  it("says which lessons a course can go live with, and what stops the others", async () => {
    const { lessons, place, read } = await waitingCourse();
    await place(null);

    const states = await read();

    expect(states.get(lessons.unwritten)).toMatchObject({ problem: null, status: "unwritten" });
    expect(states.get(lessons.ready)).toMatchObject({ problem: null, shots: 0, status: "draft" });

    expect(states.get(lessons.missing)).toMatchObject({
      problem: { code: "pickPicture" },
      shots: 2,
      status: "draft",
    });

    expect(states.get(lessons.written)).toMatchObject({ problem: null, status: "draft" });

    expect([...states.values()].filter((state) => isReadyLesson(state))).toHaveLength(2);
  });

  it("calls a lesson live only once its course is on the page", async () => {
    const { lessons, place, read } = await waitingCourse();

    await expect(read().then((states) => states.get(lessons.written)?.status)).resolves.toBe(
      "live",
    );

    await place(null);

    await expect(read().then((states) => states.get(lessons.written)?.status)).resolves.toBe(
      "draft",
    );
  });
});
