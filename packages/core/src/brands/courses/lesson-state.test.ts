import { db, eq, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { pageCourseFixture } from "@zoonk/testing/fixtures/page-lessons";
import { describe, expect, it } from "vitest";
import { type LessonDraft, type ScreenOf } from "../lesson-drafts/draft-contract";
import { readLessonStates } from "./_utils/read-lesson-states";
import { isReadyLesson } from "./lesson-state";

const picture = (pictureId: string | null): ScreenOf<"picture"> => ({
  alt: "",
  frame: null,
  id: crypto.randomUUID(),
  link: null,
  pictureId,
  ring: null,
  text: "Press the **Wall switch**.",
  type: "picture",
  video: null,
});

const said = (): ScreenOf<"words"> => ({
  id: crypto.randomUUID(),
  link: null,
  text: "In the **Hall**, press the **Wall switch**.",
  type: "words",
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
    // Only a course stands under a cover.
    cover: null,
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
      { draft: toDraft([said(), picture(crypto.randomUUID())]), lessonId: ready, organizationId },
      {
        draft: toDraft([picture(crypto.randomUUID()), picture(null)]),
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
    organizationId,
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
    expect(states.get(lessons.ready)).toMatchObject({ problem: null, status: "draft" });

    expect(states.get(lessons.missing)).toMatchObject({
      problem: { code: "pickPicture" },
      status: "draft",
    });

    expect(states.get(lessons.written)).toMatchObject({ problem: null, status: "draft" });
    expect(states.get(lessons.ready)?.missing).toStrictEqual([]);

    expect([...states.values()].filter((state) => isReadyLesson(state))).toHaveLength(2);
  });

  it("says what our AI left out without a reason, until someone changes the lesson", async () => {
    const { lessons, organizationId, place, read } = await waitingCourse();
    await place(null);
    const note = { name: "", text: "npm run send" };

    await db.insert(tables.brandDraftAsks).values({
      id: crypto.randomUUID(),
      input: {},
      kind: "lesson",
      lessonId: lessons.ready,
      organizationId,
      report: {
        leftOut: [
          { ...note, reason: "unsaid" },
          { ...note, reason: "optional", text: "npm test" },
        ],
      },
      state: "ready",
    });

    await expect(
      read().then((states) => states.get(lessons.ready)?.missing),
    ).resolves.toStrictEqual(["npm run send"]);

    await db
      .update(tables.brandLessonDrafts)
      .set({ updatedAt: new Date(Date.now() + 1000) })
      .where(eq(tables.brandLessonDrafts.lessonId, lessons.ready));

    await expect(
      read().then((states) => states.get(lessons.ready)?.missing),
    ).resolves.toStrictEqual([]);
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
