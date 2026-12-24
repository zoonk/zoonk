import { randomUUID } from "node:crypto";
import { type BrandSite, type Course, type Lesson, prisma } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { type FixtureAttrs, fixtureProvenance } from "./_utils/fixture-attrs";
import { courseFixture } from "./courses";
import { courseChapterFixture, libraryChapterFixture } from "./library-chapters";
import { chapterLessonFixture, lessonSkillFixture } from "./library-lessons";
import { playableLessonFixture } from "./playable-lessons";
import { brandFixture, productFixture } from "./products";
import { itemFixture, skillsFixture } from "./skills";
import { userFixture } from "./users";

const PROBLEM = "Send invoices that get paid on time";

function listSkillNames(count: number) {
  return Array.from({ length: count }, () => `Test skill ${randomUUID()}`);
}

/** One chapter whose lessons each teach a skill and ask one question about it. */
export async function companyCourseFixture({
  lessons = 2,
  organizationId,
  skillIds,
  title = PROBLEM,
  visibility = "public",
}: {
  lessons?: number;
  organizationId: string | null;
  /** Skills to teach instead of new ones, one per lesson. */
  skillIds?: readonly string[];
  title?: string;
  visibility?: Course["visibility"];
}) {
  const course = await courseFixture({
    isPublished: visibility === "public",
    normalizedTitle: normalizeString(title),
    organizationId,
    title,
    visibility,
  });

  const owner = { organizationId, visibility };

  const chapter = await libraryChapterFixture({
    ...owner,
    homeCourseId: course.id,
    outlineStatus: "completed",
    title,
  });

  await courseChapterFixture({ chapterId: chapter.id, courseId: course.id });

  const skills = skillIds ? [] : await skillsFixture(listSkillNames(lessons));
  const taught = skillIds ?? skills.map((skill) => skill.id);

  const created = await Promise.all(
    taught.map(async (skillId, position) => {
      const { lesson, steps } = await playableLessonFixture({
        lesson: { ...owner, homeChapterId: chapter.id } satisfies Partial<Lesson>,
      });

      const item = await itemFixture({
        organizationId,
        skillId,
        teamOnly: visibility === "private",
      });

      await Promise.all([
        chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position }),
        lessonSkillFixture({ lessonId: lesson.id, skillId }),
        ...steps
          .slice(-1)
          .map((step) =>
            prisma.orm.public.Step.where({ id: step.id }).updateAndCount({
              itemId: item.id,
              skillId,
            }),
          ),
      ]);

      return { item, lesson, skillId };
    }),
  );

  return { chapter, course, lessons: created };
}

/** An invented company with its page, one product, a problem its short course answers and one owner. */
export async function brandSiteFixture({
  name = "Papertrail Ledger",
  site,
}: { name?: string; site?: FixtureAttrs<BrandSite> } = {}) {
  const [organization, owner] = await Promise.all([brandFixture({ name }), userFixture()]);
  const organizationId = organization.id;

  const [brandSite, product, answer, member] = await Promise.all([
    prisma.orm.public.BrandSite.create({
      claimedAt: new Date(),
      color: "#2f6f4f",
      languages: ["en"],
      previewKey: randomUUID(),
      state: "ready",
      ...site,
      organizationId,
    }),
    productFixture({ name: `${name} Invoices`, organizationId }),
    companyCourseFixture({ organizationId }),
    prisma.orm.public.Member.create({ organizationId, role: "owner", userId: owner.id }),
  ]);

  const [page, problem] = await Promise.all([
    prisma.orm.public.BrandPage.create({
      example: "get paid by my customers on time",
      language: "en",
      organizationId,
      productLines: [{ line: "Sends an invoice in a minute.", productId: product.id }],
      question: "What's slowing down your invoices?",
    }),
    prisma.orm.public.BrandProblem.create({
      answerable: true,
      courseId: answer.course.id,
      identityKey: normalizeString(PROBLEM),
      language: "en",
      organizationId,
      products: (products) =>
        products.create([
          { line: "It reminds customers for you.", position: 0, productId: product.id },
        ]),
      starterPosition: 0,
      summary: "Customers pay late because invoices go out late or miss the due date.",
      title: PROBLEM,
      ...fixtureProvenance(),
    }),
  ]);

  return { answer, member, organization, owner, page, problem, product, site: brandSite };
}
