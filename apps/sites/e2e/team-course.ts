import { executeSql, found, prisma, sql } from "@zoonk/db";
import { companyCourseFixture } from "@zoonk/testing/fixtures/brands";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { mediaAssetFixture } from "@zoonk/testing/fixtures/library-steps";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { type Ids } from "./operations";
import { createAccount } from "./site-account";

/** Only in the team's own words, so any answer that holds it told someone what the team learns. */
export const PLANTED = "QUILLFEATHER";

const WORDS = `${PLANTED} bikes need two initials.`;

const LINES = '"(feedback|prompt|question|reason|reveal|text|title)": "';

/** What a teammate gets: a course only the team may open, written from a document only it may read. */
async function plantCourse(organizationId: string) {
  const owned = { organizationId, visibility: "private" } as const;

  const [{ chapter, course, lessons }, source, media] = await Promise.all([
    companyCourseFixture({ ...owned, title: WORDS }),
    sourceFixture({ ...owned, extractedText: WORDS, title: WORDS }),
    mediaAssetFixture({ ...owned, alt: WORDS }),
  ]);

  const lessonIds = lessons.map(({ lesson }) => lesson.id);
  const skillIds = lessons.map((entry) => entry.skillId);
  const itemIds = lessons.map(({ item }) => item.id);
  const planted = `"\\1": "${PLANTED} `;
  const text = { description: WORDS, title: WORDS };

  const [document] = await Promise.all([
    prisma.orm.public.BrandDocument.create({
      audience: "team",
      organizationId,
      origin: "upload",
      sources: (sources) => sources.create([{ sourceId: source.id }]),
      title: WORDS,
      url: `sources/${source.id}/playbook.pdf`,
    }),
    found(prisma.orm.public.Course.where({ id: course.id }).updateAll(text)),
    found(prisma.orm.public.Chapter.where({ id: chapter.id }).updateAll(text)),
    prisma.orm.public.Lesson.where((lesson) => lesson.id.in(lessonIds)).updateAndCount(text),
    prisma.orm.public.Skill.where((skill) => skill.id.in(skillIds)).updateAndCount({
      ...owned,
      description: WORDS,
      name: WORDS,
    }),
    executeSql(sql`
      UPDATE library_steps SET content = regexp_replace(content::text, ${LINES}, ${planted}, 'g')::jsonb
      WHERE lesson_id = ANY(${lessonIds}::uuid[])
    `),
    executeSql(sql`
      UPDATE items SET content = regexp_replace(content::text, ${LINES}, ${planted}, 'g')::jsonb
      WHERE id = ANY(${itemIds}::uuid[])
    `),
  ]);

  const steps = await prisma.orm.public.Step.where((step) => step.lessonId.in(lessonIds)).all();
  return { chapter, course, document, lessons, media, source, steps };
}

/** Someone on the team, partway into its course. */
export async function teamCourse(organizationId: string) {
  const [planted, member] = await Promise.all([plantCourse(organizationId), createAccount()]);
  const { chapter, course, document, lessons, media, source, steps } = planted;
  const { cookies, userId } = member;

  const [goal] = await Promise.all([
    goalFixture({ organizationId, primaryCourseId: course.id, title: WORDS, userId }),
    prisma.orm.public.Member.create({ organizationId, role: "member", userId }),
  ]);

  const [plan] = await Promise.all([
    planFixture({
      generatedAt: new Date(),
      goalId: goal.id,
      items: lessons.map(({ lesson, skillId }) => ({
        chapterId: chapter.id,
        kind: "lesson",
        lessonId: lesson.id,
        skillId,
      })),
    }),
    prisma.orm.public.BrandPerson.create({
      consentedAt: new Date(),
      currentGoalId: goal.id,
      organizationId,
      userId,
    }),
  ]);

  const ids: Ids = {
    chapterId: [chapter.id],
    courseId: [course.id],
    documentId: [document.id],
    goalId: [goal.id],
    itemId: lessons.map(({ item }) => item.id),
    lessonId: lessons.map(({ lesson }) => lesson.id),
    mediaAssetId: [media.id],
    planId: [plan.id],
    planItemId: plan.items.map((item) => item.id),
    skillId: lessons.map((entry) => entry.skillId),
    sourceId: [source.id],
    stepId: steps.map((step) => step.id),
  };

  return { cookies, ids, slug: course.slug };
}
