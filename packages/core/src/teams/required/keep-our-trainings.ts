import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { BRAND_NAME } from "@zoonk/utils/brand";
import { DEFAULT_LOCALE, type SupportedLocale } from "@zoonk/utils/locale";
import { normalizeString, toSlug } from "@zoonk/utils/string";
import { getAvailableCourseSlug } from "../../library/_utils/available-course-slug";
import { withSlugs } from "../../library/instruments/save-rows";
import { type Requirement } from "../../requirements/requirement-contract";
import { requirements } from "../../requirements/requirements";
import { type SystemDb, systemDb } from "../access/system-db";
import { ZOONK_TEAMS_SLUG } from "../zoonk-company";

const LEVEL = "beginner";
const LESSON_MINUTES = 5;

/** Our courses ask for eight right answers in ten, unless a law sets its own mark. */
const USUAL_MARK = 80;
const PERCENT = 100;

/** The outline is code's; whoever writes the lessons names themselves on them. */
const FROM_CARD = { model: "code", promptVersion: "law-card", runId: "law-card" };

function readWords(words: Requirement["name"], language: SupportedLocale): string {
  return words[language] ?? words.en;
}

function named(title: string) {
  return { normalizedTitle: normalizeString(title), title };
}

/** Enough in each lesson for the most hours the law asks of anybody. */
function getLessonMinutes({ lessons, time }: Requirement): number {
  const most = Math.max(
    0,
    ...time.minimum.map(({ minutes }) => (minutes === "companySets" ? 0 : minutes)),
  );

  return Math.max(LESSON_MINUTES, Math.ceil(most / lessons.length));
}

function getMark({ check }: Requirement): number {
  const [asked] = check.flatMap(({ mark }) => mark ?? []);
  return asked ? Math.round(asked * PERCENT) : USUAL_MARK;
}

async function findOurCompany(tx: TransactionClient): Promise<string> {
  await tx.organization.createMany({
    data: [{ kind: "teams", name: BRAND_NAME, slug: ZOONK_TEAMS_SLUG }],
    skipDuplicates: true,
  });

  const { id } = await tx.organization.findUniqueOrThrow({
    select: { id: true },
    where: { slug: ZOONK_TEAMS_SLUG },
  });

  await systemDb(tx, id).teamsCompany.createMany({
    data: [
      { address: ZOONK_TEAMS_SLUG, country: "US", languages: [DEFAULT_LOCALE], timeZone: "UTC" },
    ],
    skipDuplicates: true,
  });

  return id;
}

type Outline = { card: Requirement; language: SupportedLocale; organizationId: string };

/** The course of one card in one language, with its lessons named and none written. */
async function saveOutline(
  tx: TransactionClient,
  { card, language, organizationId }: Outline,
): Promise<string> {
  const title = readWords(card.name, language);
  const key = `teams-law:${card.id}`;
  const asks = new Map(card.asks.map(({ id, words }) => [id, readWords(words, language)]));
  const home = { language, organizationId, visibility: "private" as const };

  const course = await tx.course.create({
    data: {
      ...FROM_CARD,
      ...home,
      ...named(title),
      generatedAt: new Date(),
      isPublished: false,
      outlineStatus: "completed",
      slug: await getAvailableCourseSlug(tx, { home: { organizationId }, language, title }),
    },
  });

  const chapter = await tx.chapter.create({
    data: {
      ...FROM_CARD,
      ...home,
      ...named(title),
      description: title,
      homeCourseId: course.id,
      identityKey: key,
      level: LEVEL,
      objectives: [...asks.values()],
      outlineStatus: "completed",
      slug: toSlug(title) || "chapter",
    },
  });

  await tx.courseChapter.create({
    data: { chapterId: chapter.id, courseId: course.id, level: LEVEL, position: 0 },
  });

  const lessons = withSlugs(
    card.lessons.map((lesson) => ({
      covers: lesson.covers.map((id) => asks.get(id) ?? id).join(". "),
      title: readWords(lesson.title, language),
    })),
    [],
  );

  const saved = await tx.lesson.createManyAndReturn({
    data: lessons.map((lesson, position) => ({
      ...FROM_CARD,
      ...home,
      ...named(lesson.title),
      canDo: lesson.covers,
      description: lesson.covers,
      estimatedMinutes: getLessonMinutes(card),
      homeChapterId: chapter.id,
      identityKey: `${key}:${position + 1}`,
      level: LEVEL,
      slug: lesson.slug,
    })),
    select: { id: true, identityKey: true },
  });

  const idOf = new Map(saved.map(({ id, identityKey }) => [identityKey, id]));

  await tx.chapterLesson.createMany({
    data: lessons.flatMap((_, position) => {
      const lessonId = idOf.get(`${key}:${position + 1}`);
      return lessonId ? [{ chapterId: chapter.id, lessonId, position }] : [];
    }),
  });

  return course.id;
}

function getLanguages({ languages }: Requirement): SupportedLocale[] {
  return [...new Set([DEFAULT_LOCALE, ...languages])];
}

/** One card's training, with an outline in each of its languages. What's there stays as it is. */
async function keepCard(
  tx: TransactionClient,
  { card, organizationId }: Omit<Outline, "language">,
): Promise<number> {
  await lockCourseHome({ homeId: organizationId, transaction: tx });
  const db = systemDb(tx, organizationId);

  const existing = await db.teamsTraining.findFirst({
    include: { editions: { select: { language: true } } },
    where: { cardId: card.id },
  });

  const training =
    existing ??
    (await db.teamsTraining.create({
      data: { cardId: card.id, mark: getMark(card), title: card.name.en },
    }));

  const has = new Set(existing?.editions.map(({ language }) => language));
  const missing = getLanguages(card).filter((language) => !has.has(language));

  for (const language of missing) {
    // oxlint-disable-next-line no-await-in-loop -- A transaction has one connection.
    const courseId = await saveOutline(tx, { card, language, organizationId });
    // oxlint-disable-next-line no-await-in-loop -- As above.
    await db.teamsEdition.create({ data: { courseId, language, trainingId: training.id } });
  }

  return missing.length;
}

async function findWritten(tx: TransactionClient, db: SystemDb) {
  const waiting = await db.teamsEdition.findMany({ where: { readyAt: null } });

  const courses = await tx.course.findMany({
    include: {
      courseChapters: {
        include: {
          chapter: {
            select: { lessons: { select: { lesson: { select: { contentStatus: true } } } } },
          },
        },
      },
    },
    where: { id: { in: waiting.map(({ courseId }) => courseId) } },
  });

  const written = new Set(
    courses.flatMap(({ courseChapters, id }) => {
      const lessons = courseChapters.flatMap(({ chapter }) => chapter.lessons);

      return lessons.length > 0 &&
        lessons.every(({ lesson }) => lesson.contentStatus === "completed")
        ? [id]
        : [];
    }),
  );

  return waiting.filter(({ courseId }) => written.has(courseId));
}

/**
 * A law's course is offered to companies from the day every lesson of one of its languages is written, and never
 * before.
 */
async function openWritten(tx: TransactionClient, organizationId: string): Promise<number> {
  const db = systemDb(tx, organizationId);
  const written = await findWritten(tx, db);

  await db.teamsEdition.updateMany({
    data: { readyAt: new Date() },
    where: { id: { in: written.map(({ id }) => id) }, readyAt: null },
  });

  await db.teamsTraining.updateMany({
    data: { state: "ready" },
    where: { id: { in: written.map(({ trainingId }) => trainingId) }, state: "draft" },
  });

  return written.length;
}

export type KeptTrainings = { opened: number; outlined: number };

/**
 * Our own company, with one training for each law's card and its outline in each language of its place. It writes
 * no lesson and calls no model. Asked again, it adds only what's new: a card, a language, a course whose last
 * lesson was just written.
 */
export async function keepOurTrainings({
  cards = requirements,
}: { cards?: readonly Requirement[] } = {}): Promise<KeptTrainings> {
  const organizationId = await prisma.$transaction((tx) => findOurCompany(tx));

  const outlined = await cards.reduce<Promise<number>>(async (earlier, card) => {
    const before = await earlier;
    return before + (await prisma.$transaction((tx) => keepCard(tx, { card, organizationId })));
  }, Promise.resolve(0));

  const opened = await prisma.$transaction((tx) => openWritten(tx, organizationId));
  return { opened, outlined };
}
