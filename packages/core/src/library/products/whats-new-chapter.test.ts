import { db, eq, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import {
  chapterSkillFixture,
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import {
  brandFixture,
  productFixture,
  productReleaseFixture,
} from "@zoonk/testing/fixtures/products";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { describe, expect, it } from "vitest";
import { loadLearnerReleases } from "./learner-releases";
import { findWhatsNewChapter, saveWhatsNewChapter, saveWhatsNewSkills } from "./whats-new-chapter";

const NOW = new Date("2020-09-28T12:00:00Z");

const PROVENANCE = {
  generatedAt: NOW.toISOString(),
  model: "google/gemini-3.8-flash",
  promptVersion: "v1",
  runId: "compare-run",
};

async function setup() {
  const brand = await brandFixture();
  const product = await productFixture({ organizationId: brand.id });
  const course = await courseFixture({ organizationId: brand.id, productId: product.id });

  return { course, product };
}

describe(findWhatsNewChapter, () => {
  it("reuses only a What's new chapter whose lessons were all saved", async () => {
    const { course } = await setup();
    const releaseId = crypto.randomUUID();

    const [skill, chapter] = await Promise.all([
      skillFixture({ identityKey: `whats-new:${releaseId}:exportfromthepanel` }),
      libraryChapterFixture({ outlineStatus: "failed" }),
    ]);

    await Promise.all([
      courseChapterFixture({ chapterId: chapter.id, courseId: course.id, position: 50 }),
      chapterSkillFixture({ chapterId: chapter.id, skillId: skill.id }),
    ]);

    await expect(findWhatsNewChapter({ courseId: course.id, releaseId })).resolves.toBe(false);

    await db
      .update(tables.chapters)
      .set({ outlineStatus: "completed" })
      .where(eq(tables.chapters.id, chapter.id));

    await expect(findWhatsNewChapter({ courseId: course.id, releaseId })).resolves.toBe(true);
  });
});

describe(saveWhatsNewChapter, () => {
  it.each([{ label: "one skill", skills: ["Run a program", "Run a program"] }])(
    "keeps apart lessons whose titles differ only in symbols, teaching $label",
    async ({ skills: names }) => {
      const { course, product } = await setup();
      const { id: releaseId } = await productReleaseFixture({ productId: product.id });

      const lessons = ["Use C++", "Use C#"].map((title, index) => ({
        skill: names[index] ?? "",
        title,
      }));

      const whatsNew = {
        level: "beginner" as const,
        offer: "Learn the new languages.",
        skills: [...new Set(names)].map((name) => ({ description: name, name })),
        title: "What's new",
      };

      const skills = await saveWhatsNewSkills({
        courseId: course.id,
        provenance: PROVENANCE,
        releaseId,
        whatsNew,
      });

      const saved = await saveWhatsNewChapter({
        chapter: {
          description: "New languages.",
          lessons: lessons.map(({ skill, title }) => ({
            canDo: skill,
            description: skill,
            estimatedMinutes: 3,
            skills: [skill],
            title,
          })),
          objectives: [...new Set(names)],
          skillKeys: skills.map((skill) => skill.key),
          title: whatsNew.title,
          tools: [],
        },
        courseId: course.id,
        level: "beginner",
        provenance: PROVENANCE,
        releaseId,
        skills,
        workflowRunId: crypto.randomUUID(),
      });

      await db
        .update(tables.courses)
        .set({ productReleaseId: releaseId })
        .where(eq(tables.courses.id, course.id));

      await expect(
        loadLearnerReleases({ goal: { primaryCourseId: course.id }, graph: { skills: [] } }),
      ).resolves.toMatchObject([
        { chapters: [{ chapterId: saved.chapterId, title: whatsNew.title }] },
      ]);

      const titles = await db.query.lessons.findMany({
        columns: { title: true },
        where: { id: { in: [...saved.lessonIds] } },
      });

      expect(titles.map(({ title }) => title)).toStrictEqual(
        expect.arrayContaining(["Use C++", "Use C#"]),
      );
    },
  );
});
