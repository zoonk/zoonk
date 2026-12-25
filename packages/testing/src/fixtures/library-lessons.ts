import { randomUUID } from "node:crypto";
import {
  type ChapterLesson,
  type Lesson,
  type LessonSkill,
  db,
  eq,
  foundRow,
  tables,
} from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { type FixtureAttrs, fixtureProvenance } from "./_utils/fixture-attrs";

const DEFAULT_ESTIMATED_MINUTES = 4;

export type LessonAttrs = FixtureAttrs<
  Lesson,
  "heldBackDrafts" | "spec" | "stagedSummary" | "summary"
>;

function lessonData(attrs?: LessonAttrs) {
  const key = randomUUID();
  const title = attrs?.title ?? `Test Library Lesson ${key.split("-")[0]}`;

  return {
    description: "Test library lesson description",
    estimatedMinutes: DEFAULT_ESTIMATED_MINUTES,
    identityKey: `test-lesson-${key}`,
    language: "en",
    level: "beginner" as const,
    normalizedTitle: normalizeString(title),
    slug: `test-library-lesson-${key}`,
    title,
    ...fixtureProvenance(),
    ...attrs,
  };
}

/** Plans teach a title once, so the title is unique unless given. */
export async function libraryLessonFixture(attrs?: LessonAttrs) {
  return db.insert(tables.lessons).values(lessonData(attrs)).returning().then(foundRow);
}

export async function libraryLessonsFixture(
  count: number,
  attrs?: Omit<LessonAttrs, "identityKey" | "normalizedTitle" | "slug" | "title">,
) {
  return db
    .insert(tables.lessons)
    .values(Array.from({ length: count }, () => lessonData(attrs)))
    .returning();
}

/** Tests that place several lessons in parallel should pass positions. */
export async function chapterLessonFixture(
  attrs: Pick<ChapterLesson, "chapterId" | "lessonId"> & Partial<ChapterLesson>,
) {
  const position =
    attrs.position ??
    (await db.$count(tables.chapterLessons, eq(tables.chapterLessons.chapterId, attrs.chapterId)));

  return db
    .insert(tables.chapterLessons)
    .values({ ...attrs, position })
    .returning()
    .then(foundRow);
}

export async function lessonSkillFixture(attrs: Pick<LessonSkill, "lessonId" | "skillId">) {
  return db.insert(tables.lessonSkills).values(attrs).returning().then(foundRow);
}

export function heldBackDraftFixture(
  attrs: Partial<{ model: string; problems: { problem: string; screen: number | null }[] }> = {},
) {
  return {
    heldBackAt: new Date().toISOString(),
    model: "openai/gpt-6-sol",
    problems: [{ problem: "The option marked correct is wrong.", screen: 3 }],
    runId: `test-run-${randomUUID()}`,
    ...attrs,
  };
}
