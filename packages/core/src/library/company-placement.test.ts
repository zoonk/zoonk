import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { companyCourseFixture } from "@zoonk/testing/fixtures/brands";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { brandFixture } from "@zoonk/testing/fixtures/products";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { generatedProvenance } from "../_test-utils/generated-provenance";
import { mockSession } from "../_test-utils/mock-session";
import { canViewLibraryRow } from "./_utils/library-visibility";
import { attachChapterToCourse } from "./chapters/attach-course-chapter";
import { companyBank } from "./items/question-bank";
import { type LessonScreenToSave, saveLessonContent } from "./lessons/_utils/save-lesson-content";
import { createLibraryLesson } from "./lessons/create-library-lesson";
import { placeChapterLessons } from "./lessons/place-chapter-lessons";
import { ensureQuickLessons } from "./quick-lessons/quick-lessons";

const OTHER_ORGANIZATION = "Error: Content can only be placed in content of the same organization.";

const PROVENANCE = generatedProvenance({ generatedAt: new Date() });

function checkScreen(skillId: string, sourceId: string | null = null): LessonScreenToSave {
  return {
    citation: null,
    content: {
      basis: null,
      options: [
        { id: "right", isCorrect: true, reason: "It names the day.", text: "A due date" },
        { id: "wrong", isCorrect: false, reason: "It names nobody.", text: "A logo" },
      ],
      question: "What tells a customer when to pay?",
    },
    kind: "check",
    mathItem: null,
    provenance: { ...PROVENANCE, sources: sourceId ? [{ contentHash: "v1", sourceId }] : [] },
    skillId,
    standsAlone: true,
  };
}

function save({ lessonId, screens }: { lessonId: string; screens: LessonScreenToSave[] }) {
  return saveLessonContent({
    language: "en",
    lessonId,
    screens,
    summary: { ideas: [], shape: "hub" },
    workflowRunId: "writing",
  });
}

async function lessonToWrite({ chapterId, skillId }: { chapterId: string; skillId: string }) {
  const { lesson } = await createLibraryLesson({
    description: "Due dates that work",
    estimatedMinutes: 4,
    homeChapterId: chapterId,
    identityKey: `test-lesson-${randomUUID()}`,
    language: "en",
    level: "beginner",
    ownerId: null,
    provenance: PROVENANCE,
    skillIds: [skillId],
    targetLanguage: null,
    title: "Due dates that work",
  });

  await db
    .update(tables.lessons)
    .set({ contentRunId: "writing", contentStatus: "running" })
    .where(eq(tables.lessons.id, lesson.id));

  return lesson;
}

describe("a company's content", () => {
  it("is never placed in another company's course or the library's, nor theirs in its own", async () => {
    const [paper, harbor] = await Promise.all([brandFixture(), brandFixture()]);

    const courses = await Promise.all(
      [paper.id, harbor.id, null].map((organizationId) =>
        companyCourseFixture({ lessons: 1, organizationId }),
      ),
    );

    const pairs = courses.flatMap((from) =>
      courses.filter((to) => to !== from).map((to) => ({ from, to })),
    );

    const placed = await Promise.allSettled(
      pairs.flatMap(({ from, to }) => [
        attachChapterToCourse({
          chapterId: from.chapter.id,
          courseId: to.course.id,
          level: "beginner",
          position: 5,
        }),
        placeChapterLessons({
          chapterId: to.chapter.id,
          lessonIds: from.lessons.map(({ lesson }) => lesson.id),
        }),
      ]),
    );

    const refusals = placed.map((result) =>
      result.status === "rejected" ? String(result.reason) : "placed",
    );

    expect(new Set(refusals)).toStrictEqual(new Set([OTHER_ORGANIZATION]));
  });

  it("gives a lesson and its question the home course's company and audience", async () => {
    const { id: organizationId } = await brandFixture();
    const skill = await skillFixture();

    const [open, team] = await Promise.all([
      companyCourseFixture({ lessons: 1, organizationId }),
      companyCourseFixture({ lessons: 1, organizationId, visibility: "private" }),
    ]);

    const written = await Promise.all(
      [open, team].map(async ({ chapter }) => {
        const lesson = await lessonToWrite({ chapterId: chapter.id, skillId: skill.id });
        await save({ lessonId: lesson.id, screens: [checkScreen(skill.id)] });

        const item = foundRow(
          await db.query.items.findFirst({ where: { steps: { lessonId: lesson.id } } }),
        );

        return {
          item: [item.organizationId, item.teamOnly],
          lesson: [lesson.organizationId, lesson.visibility],
        };
      }),
    );

    expect(written).toStrictEqual([
      { item: [organizationId, false], lesson: [organizationId, "public"] },
      { item: [organizationId, true], lesson: [organizationId, "private"] },
    ]);
  });

  it("refuses to save a lesson everyone can open once it read the team's private document", async () => {
    const [{ id: organizationId }, { id: otherId }, skill] = await Promise.all([
      brandFixture(),
      brandFixture(),
      skillFixture(),
    ]);

    const [open, team, otherTeam, source] = await Promise.all([
      companyCourseFixture({ lessons: 1, organizationId }),
      companyCourseFixture({ lessons: 1, organizationId, visibility: "private" }),
      companyCourseFixture({ lessons: 1, organizationId: otherId, visibility: "private" }),
      sourceFixture({ organizationId, visibility: "private" }),
    ]);

    const write = async ({ chapter }: typeof open) => {
      const lesson = await lessonToWrite({ chapterId: chapter.id, skillId: skill.id });
      return save({ lessonId: lesson.id, screens: [checkScreen(skill.id, source.id)] });
    };

    await expect(write(open)).rejects.toThrow(/private material/u);
    await expect(write(otherTeam)).rejects.toThrow(/private material/u);
    await expect(write(team)).resolves.toBe(1);
  });

  it("shows a team's lesson to its members only, until they leave", async () => {
    const [{ id: organizationId }, member, customer] = await Promise.all([
      brandFixture(),
      userFixture(),
      userFixture(),
    ]);

    const [lesson] = await Promise.all([
      libraryLessonFixture({ organizationId, visibility: "private" }),
      db
        .insert(tables.members)
        .values({ organizationId, userId: member.id })
        .returning()
        .then(foundRow),
    ]);

    mockSession(customer.id);

    await expect(canViewLibraryRow(lesson, "lesson")).resolves.toBe(false);

    mockSession(member.id);

    await expect(canViewLibraryRow(lesson, "lesson")).resolves.toBe(true);

    await db.delete(tables.members).where(eq(tables.members.userId, member.id));

    await expect(canViewLibraryRow(lesson, "lesson")).resolves.toBe(false);
  });

  it("writes a skill's quick lesson again for each company", async () => {
    const [{ id: organizationId }, skill] = await Promise.all([brandFixture(), skillFixture()]);

    const [library, company] = await Promise.all([
      ensureQuickLessons({ skillIds: [skill.id] }),
      ensureQuickLessons({
        bank: companyBank({ organizationId, teamOnly: false }),
        skillIds: [skill.id],
      }),
    ]);

    const rows = await db.query.lessons.findMany({
      columns: { id: true, organizationId: true },
      where: { skills: { skillId: skill.id } },
    });

    expect(new Map(rows.map((row) => [row.organizationId, row.id]))).toStrictEqual(
      new Map([
        [null, library.get(skill.id)?.lessonId],
        [organizationId, company.get(skill.id)?.lessonId],
      ]),
    );
  });
});
