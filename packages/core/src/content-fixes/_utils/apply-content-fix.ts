import "server-only";
import { type Filter, type TransactionClient, db, eq, foundRow, sql, tables } from "@zoonk/db";
import { sitePageTags } from "../../brands/sites/get-site";
import {
  COURSE_LIST_CACHE_TAG,
  SCHOOL_LIBRARY_CACHE_TAG,
  getCourseCacheTag,
  getCourseCurriculumCacheTag,
  getCourseRouteCacheTag,
  getExamBlueprintCacheTag,
  getLibraryChapterCacheTag,
  getLibraryLessonCacheTag,
  getMediaAssetCacheTag,
  getSkillCacheTag,
  getSourceCacheTag,
  siteTag,
} from "../../cache/tags";
import { markReadingPlansChanged } from "../../learner/_utils/mark-learner-changed";
import { getChapterCacheTags } from "../../library/chapters/chapter-cache-tags";
import { lockSourceBlueprint } from "../../plans/_utils/plan-source-publication";
import { type StoredChange } from "../contract";
import { lockExamWordCorrections } from "../handlers/exam-words";
import { type FixContext } from "../handlers/fix-handler";
import { findStoredHandler } from "../handlers/registry";
import { oweExamGraphPlanRepair } from "./exam-graph-unit";
import { changesLearnerLesson } from "./lesson-version-effect";
import { type FixUnit } from "./resolved-change";
import {
  applyVocabularyUnit,
  findLessonsShowing,
  findLessonsWritten,
  isVocabularyUnit,
} from "./vocabulary-unit";

const UNIT_TABLES = {
  brandDocument: "brand_documents",
  brandOpening: "brand_openings",
  brandPage: "brand_pages",
  brandProblem: "brand_problems",
  chapter: "library_chapters",
  course: "courses",
  examBlueprint: "exam_blueprints",
  examSkillGraph: "localized_exam_skill_graphs",
  item: "items",
  itemSet: "item_sets",
  languageSkillGraph: "language_skill_graphs",
  lesson: "library_lessons",
  levelTest: "language_level_tests",
  mediaAsset: "media_assets",
  mindMap: "mind_maps",
  // Its own table is closed to this connection, and its handlers take their locks.
  officialItem: "content_writings",
  organization: "organizations",
  product: "products",
  sentence: "sentences",
  skill: "skills",
  source: "sources",
  word: "words",
} as const;

type LockedFix = { changes: readonly StoredChange[]; unit: FixUnit };

/** A lesson before anything it holds, then by kind and id. */
function byLockOrder({ unit: left }: LockedFix, { unit: right }: LockedFix): number {
  return (
    Number(right.kind === "lesson") - Number(left.kind === "lesson") ||
    left.kind.localeCompare(right.kind) ||
    left.id.localeCompare(right.id)
  );
}

async function listLockedRows(tx: TransactionClient, { changes, unit }: LockedFix) {
  return [
    ...changes.map((change) => findStoredHandler(change).lockRows(change)),
    ...(unit.kind === "course" ? [{ ids: [unit.id], table: UNIT_TABLES.course }] : []),
    ...(isVocabularyUnit(unit)
      ? [
          { ids: await findLessonsWritten(tx, changes), table: UNIT_TABLES.lesson },
          { ids: [unit.id], table: UNIT_TABLES[unit.kind] },
        ]
      : []),
  ];
}

/**
 * Lessons are locked before their screens, as publishing a version does, and rows in table and id
 * order, so two approvals and a publication never wait on each other in a cycle. A word or
 * sentence fix also writes other lessons' screens and rows, so it locks those lessons too, and its
 * word or sentence row after them, as a fix to a lesson's screens that records its words does.
 * Fixes applied together lock everything first, in that same order.
 */
export async function lockFixRows(
  tx: TransactionClient,
  fixes: readonly LockedFix[],
): Promise<void> {
  const rows: { ids: string[]; table: string }[] = [];

  for (const fix of fixes.toSorted(byLockOrder)) {
    const { kind, id } = fix.unit;

    if (kind !== "course" && !isVocabularyUnit(fix.unit)) {
      // oxlint-disable-next-line no-await-in-loop -- Units lock in a fixed order so concurrent fixes can't deadlock.
      await tx.execute(
        sql`SELECT id FROM ${sql.identifier(UNIT_TABLES[kind])} WHERE id = ${id}::uuid FOR NO KEY UPDATE`,
      );
    }
  }

  for (const fix of fixes) {
    // oxlint-disable-next-line no-await-in-loop -- An interactive transaction runs one statement at a time.
    rows.push(...(await listLockedRows(tx, fix)));
  }

  const changes = fixes.flatMap((fix) => fix.changes);
  const names = [...new Set(rows.map((row) => row.table))];

  for (const name of names.toSorted((left, right) => left.localeCompare(right))) {
    const ids = [...new Set(rows.filter((row) => row.table === name).flatMap((row) => row.ids))];

    const merge = changes.some(
      (change) =>
        change.op === "mergeInto" && findStoredHandler(change).lockRows(change).table === name,
    );

    const lock = merge ? sql`FOR UPDATE` : sql`FOR NO KEY UPDATE`;

    // oxlint-disable-next-line no-await-in-loop -- Tables lock in a fixed order so concurrent fixes can't deadlock.
    await tx.execute(
      sql`SELECT id FROM ${sql.identifier(name)} WHERE id = ANY(${sql.param(ids)}::uuid[]) ORDER BY id ${lock}`,
    );
  }
}

const TAKES_LESSONS_AWAY = new Set(["archive", "restore"]);

/**
 * An exam's wordings and shared graphs change with its learners' plans, a company's archived lesson
 * leaves the plans reading it, and one our AI gave up on can be planned again once the company
 * writes it, so those lock before the fix's own rows.
 */
export async function lockFixPlans(
  tx: TransactionClient,
  changes: readonly StoredChange[],
): Promise<void> {
  const [blueprintId] = changes.flatMap(
    (change) => findStoredHandler(change).planRoots(change).blueprintIds ?? [],
  );

  const archived = changes
    .filter(({ op }) => TAKES_LESSONS_AWAY.has(op))
    .map((change) => findStoredHandler(change).planRoots(change));

  if (archived.length > 0) {
    await markReadingPlansChanged(tx, {
      lessonIds: archived.flatMap(({ lessonIds = [] }) => lessonIds),
      skillIds: archived.flatMap(({ skillIds = [] }) => skillIds),
    });
  }

  const setAside = await tx.query.lessons.findMany({
    columns: { id: true },
    where: {
      id: { in: changes.flatMap((change) => (change.op === "setScreens" ? [change.id] : [])) },
      setAsideAt: { isNotNull: true },
    },
  });

  if (setAside.length > 0) {
    await markReadingPlansChanged(tx, { lessonIds: setAside.map(({ id }) => id) });
  }

  if (blueprintId && changes.every((change) => change.model === "ExamBlueprintWords")) {
    await lockExamWordCorrections(tx, blueprintId, changes);
  }

  if (blueprintId && changes.every((change) => change.model === "ExamSkillGraph")) {
    await lockSourceBlueprint(tx, blueprintId);
  }
}

/**
 * The lesson player reads `updatedAt` as part of the lesson version in every app.
 */
export async function applyFixChanges(
  tx: TransactionClient,
  {
    changes,
    context,
    unit,
  }: { changes: readonly StoredChange[]; context: FixContext; unit: FixUnit },
): Promise<void> {
  for (const change of changes) {
    // oxlint-disable-next-line no-await-in-loop -- Every change writes on the approval's interactive transaction, which runs one statement at a time.
    await findStoredHandler(change).apply(tx, change, context);
  }

  if (unit.kind === "lesson" && changes.some((change) => changesLearnerLesson(change))) {
    foundRow(
      await tx
        .update(tables.lessons)
        .set({ updatedAt: context.now })
        .where(eq(tables.lessons.id, unit.id))
        .returning({ id: tables.lessons.id }),
    );
  }

  if (isVocabularyUnit(unit)) {
    await applyVocabularyUnit(tx, { changes, context, unit });
  }

  if (unit.kind === "examSkillGraph") {
    await oweExamGraphPlanRepair(tx, { changes, context, graphId: unit.id });
  }
}

async function lessonCacheTags(lessonId: string): Promise<string[]> {
  const chapters = await db.query.chapterLessons.findMany({
    columns: { chapterId: true },
    where: { lessonId },
    with: { chapter: { columns: {}, with: { courses: { columns: { courseId: true } } } } },
  });

  return [
    getLibraryLessonCacheTag(lessonId),
    ...chapters.map((chapter) => getLibraryChapterCacheTag(chapter.chapterId)),
    ...chapters.flatMap((chapter) =>
      chapter.chapter.courses.map((course) => getCourseCurriculumCacheTag(course.courseId)),
    ),
  ];
}

async function courseCacheTags(courseId: string): Promise<string[]> {
  const course = await db.query.courses.findFirst({
    columns: { organizationId: true, slug: true },
    where: { id: courseId },
    with: { organization: { columns: { slug: true } } },
  });

  const brandSlug = course?.organization?.slug;

  return [
    ...(course?.organizationId ? [siteTag(course.organizationId)] : []),
    getCourseCacheTag(courseId),
    getCourseCurriculumCacheTag(courseId),
    COURSE_LIST_CACHE_TAG,
    ...(course && brandSlug
      ? [getCourseRouteCacheTag({ brandSlug, courseSlug: course.slug })]
      : []),
  ];
}

const COMPANY_UNITS = [
  "brandDocument",
  "brandOpening",
  "brandPage",
  "brandProblem",
  "product",
] as const;

async function companyOf(kind: (typeof COMPANY_UNITS)[number], id: string): Promise<string[]> {
  const select = { columns: { organizationId: true } } as const;
  const where = { id } satisfies Filter<"brandDocuments">;

  const row = await {
    brandDocument: () => db.query.brandDocuments.findFirst({ ...select, where }),
    brandOpening: () => db.query.brandOpenings.findFirst({ ...select, where }),
    brandPage: () => db.query.brandPages.findFirst({ ...select, where }),
    brandProblem: () => db.query.brandProblems.findFirst({ ...select, where }),
    product: () => db.query.products.findFirst({ ...select, where }),
  }[kind]();

  return row ? sitePageTags(row.organizationId) : [];
}

/** The cached reads in every app that show what a fix of `unit` changes. */
export async function getFixCacheTags(unit: FixUnit): Promise<string[]> {
  const company = COMPANY_UNITS.find((kind) => kind === unit.kind);

  if (company) {
    return companyOf(company, unit.id);
  }

  if (unit.kind === "officialItem") {
    return [SCHOOL_LIBRARY_CACHE_TAG];
  }

  if (
    unit.kind === "examSkillGraph" ||
    unit.kind === "languageSkillGraph" ||
    unit.kind === "mindMap"
  ) {
    return [];
  }

  if (unit.kind === "source") {
    const [steps, lessons, blueprints] = await Promise.all([
      db.query.steps.findMany({
        columns: { lessonId: true },
        where: { OR: [{ sourceId: unit.id }, { sources: { sourceId: unit.id } }] },
      }),
      db.query.lessonSources.findMany({
        columns: { lessonId: true },
        where: { sourceId: unit.id },
      }),
      db.query.examBlueprints.findMany({ columns: { id: true }, where: { sourceId: unit.id } }),
    ]);

    const tags = await Promise.all(
      [...new Set([...steps, ...lessons].map((row) => row.lessonId))].map((id) =>
        lessonCacheTags(id),
      ),
    );

    return [
      ...new Set([
        getSourceCacheTag(unit.id),
        ...tags.flat(),
        ...blueprints.map((row) => getExamBlueprintCacheTag(row.id)),
      ]),
    ];
  }

  if (unit.kind === "skill") {
    return [getSkillCacheTag(unit.id)];
  }

  if (unit.kind === "mediaAsset") {
    return [getMediaAssetCacheTag(unit.id)];
  }

  if (unit.kind === "examBlueprint") {
    return [getExamBlueprintCacheTag(unit.id)];
  }

  if (unit.kind === "lesson") {
    return [...new Set(await lessonCacheTags(unit.id))];
  }

  if (isVocabularyUnit(unit)) {
    const lessonIds = await findLessonsShowing(db, unit);
    const tags = await Promise.all(lessonIds.map((id) => lessonCacheTags(id)));
    return [...new Set(tags.flat())];
  }

  if (unit.kind === "chapter") {
    return getChapterCacheTags(unit.id);
  }

  if (unit.kind === "organization") {
    const courses = await db.query.courses.findMany({
      columns: { id: true },
      where: { organizationId: unit.id },
    });

    const tags = await Promise.all(courses.map((course) => courseCacheTags(course.id)));
    return [...new Set([...sitePageTags(unit.id), COURSE_LIST_CACHE_TAG, ...tags.flat()])];
  }

  return unit.kind === "course" ? courseCacheTags(unit.id) : [];
}
