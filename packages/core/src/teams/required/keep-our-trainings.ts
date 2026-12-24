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
import { type LawLesson, getLawKey, listLawLessons, readWords } from "./_utils/law-lessons";

const LEVEL = "beginner";

/** Our courses ask for eight right answers in ten, unless a law sets its own mark. */
const USUAL_MARK = 80;
const PERCENT = 100;

/** The outline is code's; whoever writes the lessons names themselves on them. */
const FROM_CARD = { model: "code", promptVersion: "law-card", runId: "law-card" };

function named(title: string) {
  return { normalizedTitle: normalizeString(title), title };
}

function getMark({ check }: Requirement): number {
  const [asked] = check.flatMap(({ mark }) => mark ?? []);
  return asked ? Math.round(asked * PERCENT) : USUAL_MARK;
}

/** Moves with each change of the law that changed our lessons. */
function getVersion({ changes = [] }: Requirement): number {
  return 1 + changes.filter(({ inLessons }) => inLessons).length;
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

/** One for each lesson, which its questions train. */
async function saveSkills(
  tx: TransactionClient,
  {
    home,
    idOf,
    lessons,
  }: {
    home: { language: string; organizationId: string; visibility: "private" };
    idOf: ReadonlyMap<string, string>;
    lessons: readonly LawLesson[];
  },
): Promise<void> {
  const skills = await tx.skill.createManyAndReturn({
    data: lessons.map(({ covers, identityKey, title }) => ({
      ...FROM_CARD,
      ...home,
      description: covers,
      identityKey,
      level: LEVEL,
      name: title,
      normalizedName: normalizeString(title),
    })),
    select: { id: true, identityKey: true },
  });

  await tx.lessonSkill.createMany({
    data: skills.flatMap(({ id: skillId, identityKey }) => {
      const lessonId = idOf.get(identityKey);
      return lessonId ? [{ lessonId, skillId }] : [];
    }),
  });
}

/** The course of one card in one language, with its lessons named and none written. */
async function saveOutline(
  tx: TransactionClient,
  { card, language, organizationId }: Outline,
): Promise<string> {
  const title = readWords(card.name, language);
  const key = getLawKey(card);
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

  const lessons = withSlugs(listLawLessons({ card, language }), []);

  const saved = await tx.lesson.createManyAndReturn({
    data: lessons.map(({ covers, identityKey, minutes, slug, title: lessonTitle }) => ({
      ...FROM_CARD,
      ...home,
      ...named(lessonTitle),
      canDo: covers,
      description: covers,
      estimatedMinutes: minutes,
      homeChapterId: chapter.id,
      identityKey,
      level: LEVEL,
      slug,
    })),
    select: { id: true, identityKey: true },
  });

  const idOf = new Map(saved.map(({ id, identityKey }) => [identityKey, id]));

  await saveSkills(tx, { home, lessons, idOf });

  await tx.chapterLesson.createMany({
    data: lessons.flatMap(({ identityKey }, position) => {
      const lessonId = idOf.get(identityKey);
      return lessonId ? [{ chapterId: chapter.id, lessonId, position }] : [];
    }),
  });

  return course.id;
}

function getLanguages({ languages }: Requirement): SupportedLocale[] {
  return [...new Set([DEFAULT_LOCALE, ...languages])];
}

/** One card's training. What's there stays as it is, but for the version a change of the law moved. */
async function keepTraining(db: SystemDb, card: Requirement): Promise<string> {
  const version = getVersion(card);

  await db.teamsTraining.createMany({
    data: [{ cardId: card.id, mark: getMark(card), title: card.name.en, version }],
    skipDuplicates: true,
  });

  const { id } = await db.teamsTraining.findFirstOrThrow({ where: { cardId: card.id } });

  await db.teamsTraining.updateMany({ data: { version }, where: { id, version: { lt: version } } });

  return id;
}

/** Its outline in one language, once. */
async function keepOutline(tx: TransactionClient, outline: Outline): Promise<number> {
  const { card, language, organizationId } = outline;
  await lockCourseHome({ homeId: organizationId, transaction: tx });

  const db = systemDb(tx, organizationId);
  const trainingId = await keepTraining(db, card);
  const existing = await db.teamsEdition.findFirst({ where: { language, trainingId } });

  if (existing) {
    return 0;
  }

  const courseId = await saveOutline(tx, outline);
  await db.teamsEdition.create({ data: { courseId, language, trainingId } });
  return 1;
}

/** What the cards ask for that isn't there yet, so a day with nothing new writes nothing. */
async function listMissing(
  organizationId: string,
  cards: readonly Requirement[],
): Promise<Outline[]> {
  const kept = await systemDb(prisma, organizationId).teamsTraining.findMany({
    include: { editions: { select: { language: true } } },
    where: { cardId: { in: cards.map(({ id }) => id) } },
  });

  return cards.flatMap((card) => {
    const training = kept.find(({ cardId }) => cardId === card.id);
    const has = new Set(training?.editions.map(({ language }) => language));
    const isBehind = training && training.version < getVersion(card);

    return getLanguages(card)
      .filter((language) => isBehind || !has.has(language))
      .map((language) => ({ card, language, organizationId }));
  });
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

/** After staff's batch wrote lessons of ours. Two at once each look after both are saved, so the last one sees all. */
export async function openWrittenTrainings(): Promise<void> {
  const ours = await prisma.organization.findUnique({ where: { slug: ZOONK_TEAMS_SLUG } });

  if (ours) {
    await prisma.$transaction((tx) => openWritten(tx, ours.id));
  }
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

  const missing = await listMissing(organizationId, cards);

  // One write for each language, so a slow one never undoes the others.
  const outlined = await missing.reduce<Promise<number>>(async (earlier, outline) => {
    const before = await earlier;
    return before + (await prisma.$transaction((tx) => keepOutline(tx, outline)));
  }, Promise.resolve(0));

  const opened = await prisma.$transaction((tx) => openWritten(tx, organizationId));
  return { opened, outlined };
}
