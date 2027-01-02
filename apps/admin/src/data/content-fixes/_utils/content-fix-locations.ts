import "server-only";
import { examName } from "@/lib/exam-name";
import { listItemNames } from "@zoonk/core/schools/library/shared-items";
import { type ContentFixUnit, db } from "@zoonk/db";
import { getMainPageUrl } from "@zoonk/utils/url";

export type ContentFixLocation = {
  adminHref: string | null;
  language: string | null;
  /** What a language course teaches; `language` is the language it's taught in. */
  targetLanguage?: string;
  mainUrl: string | null;
  /** From the course down to what the fix changes; empty once the content was deleted. */
  trail: string[];
};

type Unit = { unit: ContentFixUnit; unitId: string };

const courseSelect = {
  columns: { id: true, language: true, slug: true, title: true },
  with: { organization: { columns: { slug: true } } },
} as const;

const chapterSelect = {
  columns: { id: true, language: true, slug: true, title: true },
  with: { homeCourse: { ...courseSelect } },
} as const;

type CourseRow = {
  id: string;
  language: string;
  organization: { slug: string } | null;
  slug: string;
  title: string;
};

type ChapterRow = {
  homeCourse: CourseRow | null;
  id: string;
  language: string;
  slug: string;
  title: string;
};

function coursePath(course: CourseRow | null): string | null {
  return course?.organization ? `/b/${course.organization.slug}/c/${course.slug}` : null;
}

function mainUrl({ language, path }: { language: string; path: string | null }): string | null {
  return path ? getMainPageUrl({ locale: language, path }) : null;
}

function courseLocation(course: CourseRow): ContentFixLocation {
  return {
    adminHref: `/courses/${course.id}`,
    language: course.language,
    mainUrl: mainUrl({ language: course.language, path: coursePath(course) }),
    trail: [course.title],
  };
}

function chapterLocation(chapter: ChapterRow): ContentFixLocation {
  const course = coursePath(chapter.homeCourse);

  return {
    adminHref: chapter.homeCourse ? `/courses/${chapter.homeCourse.id}` : null,
    language: chapter.language,
    mainUrl: mainUrl({
      language: chapter.language,
      path: course ? `${course}/ch/${chapter.slug}` : null,
    }),
    trail: [chapter.homeCourse?.title, chapter.title].filter((title) => title !== undefined),
  };
}

function idsOf(units: readonly Unit[], kind: ContentFixUnit): string[] {
  return [...new Set(units.filter((unit) => unit.unit === kind).map((unit) => unit.unitId))];
}

async function loadLessons(ids: string[]) {
  const lessons = await db.query.lessons.findMany({
    columns: { id: true, language: true, targetLanguage: true, title: true },
    where: { id: { in: [...ids] } },
    with: { homeChapter: { ...chapterSelect } },
  });

  return lessons.map((lesson): [string, ContentFixLocation] => [
    lesson.id,
    {
      adminHref: `/lessons/${lesson.id}`,
      language: lesson.language,
      mainUrl: mainUrl({ language: lesson.language, path: `/learn/${lesson.id}` }),
      targetLanguage: lesson.targetLanguage ?? undefined,
      trail: [
        ...(lesson.homeChapter ? chapterLocation(lesson.homeChapter).trail : []),
        lesson.title,
      ],
    },
  ]);
}

async function loadChapters(ids: string[]) {
  const chapters = await db.query.chapters.findMany({
    ...chapterSelect,
    where: { id: { in: [...ids] } },
  });

  return chapters.map((chapter): [string, ContentFixLocation] => [
    chapter.id,
    chapterLocation(chapter),
  ]);
}

async function loadCourses(ids: string[]) {
  const courses = await db.query.courses.findMany({
    ...courseSelect,
    where: { id: { in: [...ids] } },
  });

  return courses.map((course): [string, ContentFixLocation] => [course.id, courseLocation(course)]);
}

async function loadItems(ids: string[]) {
  const items = await db.query.items.findMany({
    columns: { id: true },
    where: { id: { in: [...ids] } },
    with: { skill: { columns: { language: true, name: true } } },
  });

  return items.map((item): [string, ContentFixLocation] => [
    item.id,
    {
      adminHref: `/items/${item.id}`,
      language: item.skill.language,
      mainUrl: null,
      trail: [item.skill.name, "Practice question"],
    },
  ]);
}

async function loadLevelTests(ids: string[]) {
  const banks = await db.query.languageLevelTests.findMany({
    columns: { id: true, language: true, targetLanguage: true },
    where: { id: { in: [...ids] } },
  });

  return banks.map((bank): [string, ContentFixLocation] => [
    bank.id,
    {
      adminHref: null,
      language: bank.language,
      mainUrl: null,
      targetLanguage: bank.targetLanguage,
      trail: ["Level test"],
    },
  ]);
}

async function loadShared(units: readonly Unit[]): Promise<[string, ContentFixLocation][]> {
  const [skills, sources, exams, assets, sets, maps, icons] = await Promise.all([
    db.query.skills.findMany({
      columns: { id: true, language: true, name: true },
      where: { id: { in: idsOf(units, "skill") } },
    }),
    db.query.sources.findMany({
      columns: { id: true, language: true, title: true },
      where: { id: { in: idsOf(units, "source") } },
    }),
    db.query.examBlueprints.findMany({
      columns: { id: true, language: true, role: true },
      where: { id: { in: idsOf(units, "examBlueprint") } },
      with: { exam: { columns: { name: true } } },
    }),
    db.query.mediaAssets.findMany({
      columns: { alt: true, id: true, language: true },
      where: { id: { in: idsOf(units, "mediaAsset") } },
    }),
    db.query.itemSets.findMany({
      columns: { id: true, language: true },
      where: { id: { in: idsOf(units, "itemSet") } },
    }),
    db.query.mindMaps.findMany({
      columns: { id: true, language: true, title: true },
      where: { id: { in: idsOf(units, "mindMap") } },
    }),
    db.query.lessonIcons.findMany({
      columns: { id: true, name: true },
      where: { id: { in: idsOf(units, "lessonIcon") } },
    }),
  ]);

  return [
    ...skills.map((row) => ({ ...row, title: row.name })),
    ...sources,
    ...exams.map((row) => ({ ...row, title: examName(row) })),
    ...assets.map((row) => ({ ...row, title: row.alt ?? "Media asset" })),
    ...sets.map((row) => ({ ...row, title: "Question set" })),
    ...maps.map((row) => ({ ...row, title: `Mind map “${row.title}”` })),
    ...icons.map((row) => ({ id: row.id, language: null, title: `Icon “${row.name}”` })),
  ].map((row) => [
    row.id,
    { adminHref: null, language: row.language, mainUrl: null, trail: [row.title] },
  ]);
}

async function loadVocabulary(units: readonly Unit[]): Promise<[string, ContentFixLocation][]> {
  const [words, sentences] = await Promise.all([
    db.query.words.findMany({
      columns: { id: true, targetLanguage: true, word: true },
      where: { id: { in: idsOf(units, "word") } },
    }),
    db.query.sentences.findMany({
      columns: { id: true, sentence: true, targetLanguage: true },
      where: { id: { in: idsOf(units, "sentence") } },
    }),
  ]);

  return [
    ...words.map((row) => ({ ...row, title: `Word “${row.word}”` })),
    ...sentences.map((row) => ({ ...row, title: `Sentence “${row.sentence}”` })),
  ].map((row) => [
    row.id,
    { adminHref: null, language: row.targetLanguage, mainUrl: null, trail: [row.title] },
  ]);
}

async function loadBrands(units: readonly Unit[]): Promise<[string, ContentFixLocation][]> {
  const [products, brands, pages, problems] = await Promise.all([
    db.query.products.findMany({
      columns: { id: true, name: true },
      where: { id: { in: idsOf(units, "product") } },
      with: { organization: { columns: { name: true } } },
    }),
    db.query.organizations.findMany({
      columns: { id: true, name: true },
      where: { id: { in: idsOf(units, "organization") } },
    }),
    db.query.brandPages.findMany({
      columns: { id: true, language: true },
      where: { id: { in: idsOf(units, "brandPage") } },
      with: { organization: { columns: { name: true } } },
    }),
    db.query.brandProblems.findMany({
      columns: { id: true, title: true },
      where: { id: { in: idsOf(units, "brandProblem") } },
      with: { organization: { columns: { name: true } } },
    }),
  ]);

  return [
    ...products.map((row) => ({ id: row.id, trail: [row.organization.name, row.name] })),
    ...brands.map((row) => ({ id: row.id, trail: [row.name] })),
    ...problems.map((row) => ({ id: row.id, trail: [row.organization.name, row.title] })),
    ...pages.map((row) => ({
      id: row.id,
      trail: [row.organization.name, `Page · ${row.language}`],
    })),
  ].map((row) => [row.id, { adminHref: null, language: null, mainUrl: null, trail: row.trail }]);
}

async function loadOfficialItems(ids: string[]) {
  const items = await listItemNames(ids);

  return items.map(({ code, id, title }): [string, ContentFixLocation] => [
    id,
    {
      adminHref: null,
      language: null,
      mainUrl: null,
      // Two states can use one code.
      trail: ["Schools", [code, title].filter(Boolean).join(" ")],
    },
  ]);
}

const MISSING: ContentFixLocation = { adminHref: null, language: null, mainUrl: null, trail: [] };

/** Where each fix's content lives now, read fresh: a fix keeps plain ids, so the content may be gone. */
export async function loadContentFixLocations(units: readonly Unit[]) {
  const [lessons, chapters, courses, items, levelTests, shared, vocabulary, brands, officialItems] =
    await Promise.all([
      loadLessons(idsOf(units, "lesson")),
      loadChapters(idsOf(units, "chapter")),
      loadCourses(idsOf(units, "course")),
      loadItems(idsOf(units, "item")),
      loadLevelTests(idsOf(units, "levelTest")),
      loadShared(units),
      loadVocabulary(units),
      loadBrands(units),
      loadOfficialItems(idsOf(units, "officialItem")),
    ]);

  const graphs: [string, ContentFixLocation][] = units
    .filter((unit) => unit.unit === "examSkillGraph" || unit.unit === "languageSkillGraph")
    .map((unit) => [
      unit.unitId,
      {
        adminHref: null,
        language: null,
        mainUrl: null,
        trail: [unit.unit === "examSkillGraph" ? "Exam skill graph" : "Language skill graph"],
      },
    ]);

  const locations = new Map([
    ...graphs,
    ...lessons,
    ...chapters,
    ...courses,
    ...items,
    ...levelTests,
    ...shared,
    ...vocabulary,
    ...brands,
    ...officialItems,
  ]);

  return (unit: Unit): ContentFixLocation => locations.get(unit.unitId) ?? MISSING;
}
