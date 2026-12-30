import { randomUUID } from "node:crypto";
import {
  type BrandOpening,
  type BrandSite,
  type Course,
  type Lesson,
  db,
  eq,
  foundRow,
  tables,
} from "@zoonk/db";
import { OpeningSection } from "@zoonk/db/enums";
import { normalizeString } from "@zoonk/utils/string";
import { type FixtureAttrs, fixtureProvenance } from "./_utils/fixture-attrs";
import { courseFixture } from "./courses";
import { courseChapterFixture, libraryChapterFixture } from "./library-chapters";
import { chapterLessonFixture, lessonSkillFixture } from "./library-lessons";
import { playableLessonFixture } from "./playable-lessons";
import { brandFixture, productFixture, productWordsFixture } from "./products";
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
        db
          .update(tables.steps)
          .set({ itemId: item.id, skillId })
          .where(eq(tables.steps.id, foundRow(steps.at(-1)).id)),
      ]);

      return { item, lesson, skillId };
    }),
  );

  return { chapter, course, lessons: created };
}

/** A company's job with what its posting says, in the language its lines are in. */
export async function openingFixture({
  language = "en",
  lines = {},
  ...attrs
}: Omit<FixtureAttrs<BrandOpening>, "language"> &
  Pick<BrandOpening, "organizationId"> & {
    language?: string;
    lines?: Partial<Record<OpeningSection, readonly string[]>>;
  }) {
  const slug = attrs.slug ?? `job-${randomUUID()}`;

  const opening = foundRow(
    await db
      .insert(tables.brandOpenings)
      .values({
        applyUrl: `https://apply.example/${slug}`,
        title: "Workshop Mechanic",
        ...attrs,
        language,
        slug,
      })
      .returning(),
  );

  const said = Object.values(OpeningSection).flatMap((section) =>
    (lines[section] ?? []).map((text, position) => ({ position, section, text })),
  );

  await Promise.all(
    said.map(async ({ position, section, text }) => {
      const line = foundRow(
        await db
          .insert(tables.openingLines)
          .values({ openingId: opening.id, position, section })
          .returning(),
      );

      await db.insert(tables.openingLineWords).values({ language, lineId: line.id, text });
    }),
  );

  return opening;
}

/** An invented company with its page, one product, a problem its short course answers and one owner. */
export async function brandSiteFixture({
  name = "Papertrail Ledger",
  site,
}: { name?: string; site?: FixtureAttrs<BrandSite> } = {}) {
  const [organization, owner] = await Promise.all([brandFixture({ name }), userFixture()]);
  const organizationId = organization.id;

  const [brandSite, product, answer, member] = await Promise.all([
    db
      .insert(tables.brandSites)
      .values({
        claimedAt: new Date(),
        color: "#2f6f4f",
        languages: ["en"],
        previewKey: randomUUID(),
        state: "ready",
        ...site,
        organizationId,
      })
      .returning()
      .then(foundRow),
    productFixture({ name: `${name} Invoices`, organizationId }),
    companyCourseFixture({ organizationId }),
    db
      .insert(tables.members)
      .values({ organizationId, role: "owner", userId: owner.id })
      .returning()
      .then(foundRow),
  ]);

  const [page, problem] = await Promise.all([
    db
      .insert(tables.brandPages)
      .values({ example: "get paid by my customers on time", language: "en", organizationId })
      .returning()
      .then(foundRow),
    db
      .insert(tables.brandProblems)
      .values({
        answerable: true,
        courseId: answer.course.id,
        identityKey: normalizeString(PROBLEM),
        language: "en",
        organizationId,
        summary: "Customers pay late because invoices go out late or miss the due date.",
        title: PROBLEM,
        ...fixtureProvenance(),
      })
      .returning()
      .then(foundRow),
    productWordsFixture({ line: "Sends an invoice in a minute.", productId: product.id }),
  ]);

  await db
    .insert(tables.brandProblemProducts)
    .values({
      line: "It reminds customers for you.",
      position: 0,
      problemId: problem.id,
      productId: product.id,
    });

  return { answer, member, organization, owner, page, problem, product, site: brandSite };
}
