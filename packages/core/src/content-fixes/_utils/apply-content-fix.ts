import "server-only";
import {
  type Sql,
  type TransactionClient,
  and,
  found,
  or,
  prisma,
  queryRows,
  related,
  sql,
} from "@zoonk/db";
import { sitePageTags } from "../../brands/sites/get-site";
import {
  COURSE_LIST_CACHE_TAG,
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
  brandDocument: sql`brand_documents`,
  brandOpening: sql`brand_openings`,
  brandPage: sql`brand_pages`,
  brandProblem: sql`brand_problems`,
  chapter: sql`library_chapters`,
  course: sql`courses`,
  examBlueprint: sql`exam_blueprints`,
  examSkillGraph: sql`localized_exam_skill_graphs`,
  item: sql`items`,
  itemSet: sql`item_sets`,
  languageSkillGraph: sql`language_skill_graphs`,
  lesson: sql`library_lessons`,
  levelTest: sql`language_level_tests`,
  mediaAsset: sql`media_assets`,
  mindMap: sql`mind_maps`,
  organization: sql`organizations`,
  product: sql`products`,
  sentence: sql`sentences`,
  skill: sql`skills`,
  source: sql`sources`,
  word: sql`words`,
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

const tableName = (table: Sql) => table.strings.join("");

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
  const rows: { ids: string[]; table: Sql }[] = [];

  for (const fix of fixes.toSorted(byLockOrder)) {
    const { kind, id } = fix.unit;

    if (kind !== "course" && !isVocabularyUnit(fix.unit)) {
      // oxlint-disable-next-line no-await-in-loop -- Units lock in a fixed order so concurrent fixes can't deadlock.
      await queryRows(
        sql`SELECT id FROM ${UNIT_TABLES[kind]} WHERE id = ${id}::uuid FOR NO KEY UPDATE`,
        {},
        tx,
      );
    }
  }

  for (const fix of fixes) {
    // oxlint-disable-next-line no-await-in-loop -- An interactive transaction runs one statement at a time.
    rows.push(...(await listLockedRows(tx, fix)));
  }

  const changes = fixes.flatMap((fix) => fix.changes);
  const tables = [...new Map(rows.map((row) => [tableName(row.table), row.table])).entries()];

  for (const [name, table] of tables.toSorted(([left], [right]) => left.localeCompare(right))) {
    const ids = [
      ...new Set(rows.filter((row) => tableName(row.table) === name).flatMap((row) => row.ids)),
    ];

    const merge = changes.some(
      (change) =>
        change.op === "mergeInto" &&
        tableName(findStoredHandler(change).lockRows(change).table) === name,
    );

    const lock = merge ? sql`FOR UPDATE` : sql`FOR NO KEY UPDATE`;

    // oxlint-disable-next-line no-await-in-loop -- Tables lock in a fixed order so concurrent fixes can't deadlock.
    await queryRows(
      sql`SELECT id FROM ${table} WHERE id = ANY(${ids}::uuid[]) ORDER BY id ${lock}`,
      {},
      tx,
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

  const setAside = await tx.orm.public.Lesson.where((row) =>
    and(
      row.id.in(changes.flatMap((change) => (change.op === "setScreens" ? [change.id] : []))),
      row.setAsideAt.isNotNull(),
    ),
  )
    .select("id")
    .all();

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
    await found(tx.orm.public.Lesson.where({ id: unit.id }).updateAll({ updatedAt: context.now }));
  }

  if (isVocabularyUnit(unit)) {
    await applyVocabularyUnit(tx, { changes, context, unit });
  }

  if (unit.kind === "examSkillGraph") {
    await oweExamGraphPlanRepair(tx, { changes, context, graphId: unit.id });
  }
}

async function lessonCacheTags(lessonId: string): Promise<string[]> {
  const chapters = await prisma.orm.public.ChapterLesson.where({ lessonId })
    .select("chapterId")
    .include("chapter", (chapter) =>
      chapter.select("id").include("courses", (courses) => courses.select("courseId")),
    )
    .all();

  return [
    getLibraryLessonCacheTag(lessonId),
    ...chapters.map((chapter) => getLibraryChapterCacheTag(chapter.chapterId)),
    ...chapters.flatMap((chapter) =>
      related(chapter.chapter).courses.map((course) =>
        getCourseCurriculumCacheTag(course.courseId),
      ),
    ),
  ];
}

async function courseCacheTags(courseId: string): Promise<string[]> {
  const course = await prisma.orm.public.Course.where({ id: courseId })
    .select("organizationId", "slug")
    .include("organization", (organization) => organization.select("slug"))
    .first();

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
  const { BrandDocument, BrandOpening, BrandPage, BrandProblem, Product } = prisma.orm.public;

  const row = await {
    brandDocument: () => BrandDocument.where({ id }).select("organizationId").first(),
    brandOpening: () => BrandOpening.where({ id }).select("organizationId").first(),
    brandPage: () => BrandPage.where({ id }).select("organizationId").first(),
    brandProblem: () => BrandProblem.where({ id }).select("organizationId").first(),
    product: () => Product.where({ id }).select("organizationId").first(),
  }[kind]();

  return row ? sitePageTags(row.organizationId) : [];
}

/** The cached reads in every app that show what a fix of `unit` changes. */
export async function getFixCacheTags(unit: FixUnit): Promise<string[]> {
  const company = COMPANY_UNITS.find((kind) => kind === unit.kind);

  if (company) {
    return companyOf(company, unit.id);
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
      prisma.orm.public.Step.where((row) =>
        or(
          row.sourceId.eq(unit.id),
          row.sources.some((source) => source.sourceId.eq(unit.id)),
        ),
      )
        .select("lessonId")
        .all(),
      prisma.orm.public.LessonSource.where({ sourceId: unit.id }).select("lessonId").all(),
      prisma.orm.public.ExamBlueprint.where({ sourceId: unit.id }).select("id").all(),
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
    const lessonIds = await findLessonsShowing(prisma, unit);
    const tags = await Promise.all(lessonIds.map((id) => lessonCacheTags(id)));
    return [...new Set(tags.flat())];
  }

  if (unit.kind === "chapter") {
    return getChapterCacheTags(unit.id);
  }

  if (unit.kind === "organization") {
    const courses = await prisma.orm.public.Course.where({ organizationId: unit.id })
      .select("id")
      .all();

    const tags = await Promise.all(courses.map((course) => courseCacheTags(course.id)));
    return [...new Set([...sitePageTags(unit.id), COURSE_LIST_CACHE_TAG, ...tags.flat()])];
  }

  return unit.kind === "course" ? courseCacheTags(unit.id) : [];
}
