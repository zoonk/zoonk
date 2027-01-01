import { db, eq, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { companyWorld } from "../../_test-utils/company-world";
import { undoBrandChanges } from "../changes/publish-brand-changes";
import { addCoursePart } from "./add-course-part";
import { getBrandCourse } from "./get-brand-course";
import { getBrandLesson } from "./get-brand-lesson";

const lesson = { description: "What fits on a rack.", title: "Pick a bag" };

describe(addCoursePart, () => {
  it("adds a course whose first lesson opens empty, once however often it's sent", async () => {
    const world = await companyWorld();
    await signInAs(world.owner);
    const { organizationId } = world;

    const input = {
      part: {
        description: "Pack a bike.",
        kind: "teamCourse",
        language: "en",
        lesson: "Pick a bag",
        title: "Bags",
      },
      requestKey: crypto.randomUUID(),
    };

    const added = await addCoursePart({ input, organizationId });
    const again = await addCoursePart({ input, organizationId });

    expect(added).toMatchObject({ status: "published" });
    expect(again).toStrictEqual(added);

    const { courseId = "", lessonId = "" } = added;

    await expect(getBrandCourse({ courseId, organizationId })).resolves.toMatchObject({
      course: {
        chapters: [{ lessons: [{ id: lessonId, state: { status: "unwritten" } }] }],
        teamOnly: true,
      },
    });

    await expect(getBrandLesson({ lessonId, organizationId })).resolves.toMatchObject({
      lesson: { screens: [], writing: "pending" },
    });

    await expect(
      db.$count(tables.brandHolds, eq(tables.brandHolds.organizationId, organizationId)),
    ).resolves.toBe(0);
  });

  it("adds a chapter with its first lesson, which one undo takes back, and nothing to another company", async () => {
    const [world, theirs] = await Promise.all([companyWorld(), companyWorld()]);
    await signInAs(world.owner);
    const { courseId, organizationId } = world;

    const add = (part: object) =>
      addCoursePart({ input: { part, requestKey: crypto.randomUUID() }, organizationId });

    const readTitles = async () => {
      const read = await getBrandCourse({ courseId, organizationId });
      return read.status === "ready" ? read.course.chapters.map(({ title }) => title) : [];
    };

    const before = await readTitles();
    const added = await add({ courseId, kind: "teamChapter", lesson, title: "Bags" });

    await expect(readTitles()).resolves.toStrictEqual([...before, "Bags"]);

    await undoBrandChanges({
      input: { batchId: "batchId" in added ? added.batchId : "" },
      organizationId,
    });

    await expect(readTitles()).resolves.toStrictEqual(before);

    const forged = await Promise.all([
      add({ courseId: theirs.courseId, kind: "teamChapter", lesson, title: "Bags" }),
      add({ ...lesson, chapterId: theirs.chapterId, kind: "teamLesson" }),
    ]);

    expect(forged.map(({ status }) => status)).toStrictEqual(["invalid", "invalid"]);
  });
});
