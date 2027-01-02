import "server-only";
import { type TransactionClient, db, foundRow, tables } from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { normalizeString, toSlug } from "@zoonk/utils/string";
import { inTurn } from "../../_utils/in-turn";
import { getAvailableCourseSlug } from "../../library/_utils/available-course-slug";
import { getContentCountryScope } from "../../library/content-country";
import { withSlugs } from "../../library/instruments/save-rows";
import { lawCourses } from "../../requirements/course-hours";
import { type Requirement } from "../../requirements/requirement-contract";
import { matching } from "../access/matching";
import { type SystemDb, systemDb } from "../access/system-db";
import { findOurCompany } from "../our-company";
import { findLawLessonIcons } from "../pictures/law-lesson-pictures";
import { settleLaws } from "../writing/settle-laws";
import { getMark } from "./_utils/get-mark";
import {
  type LawLesson,
  getLawKey,
  listCourseLanguages,
  listLawLessons,
  readWords,
} from "./_utils/law-lessons";

const LEVEL = "beginner" as const;

/** The outline is code's; whoever writes the lessons names themselves on them. */
const FROM_CARD = { model: "code", promptVersion: "law-card", runId: "law-card" };

function named(title: string) {
  return { normalizedTitle: normalizeString(title), title };
}

function getVersion({ changes = [] }: Requirement): number {
  return 1 + changes.filter(({ inLessons }) => inLessons).length;
}

/** A law of several countries has each of its languages as its own country speaks it. */
function getCountry({ places }: Requirement, language: string): string | null {
  const countries = new Set(places.map(({ country }) => country));
  const [country] = countries;
  return countries.size === 1 ? getContentCountryScope({ country, language }) : null;
}

type Outline = { card: Requirement; language: SupportedLocale; organizationId: string };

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
  const skills =
    lessons.length === 0
      ? []
      : await tx
          .insert(tables.skills)
          .values(
            lessons.map(({ covers, identityKey, title }) => ({
              ...FROM_CARD,
              ...home,
              description: covers,
              identityKey,
              level: LEVEL,
              name: title,
              normalizedName: normalizeString(title),
            })),
          )
          .returning({ id: tables.skills.id, identityKey: tables.skills.identityKey });

  const rows = skills.flatMap(({ id: skillId, identityKey }) => {
    const lessonId = idOf.get(identityKey);
    return lessonId ? [{ lessonId, skillId }] : [];
  });

  if (rows.length > 0) {
    await tx.insert(tables.lessonSkills).values(rows);
  }
}

async function saveOutline(
  tx: TransactionClient,
  { card, language, organizationId }: Outline,
): Promise<string> {
  const title = readWords(card.name, language);
  const key = getLawKey(card);
  const asks = new Map(card.asks.map(({ id, words }) => [id, readWords(words, language)]));
  const home = { language, organizationId, visibility: "private" as const };

  const course = foundRow(
    await tx
      .insert(tables.courses)
      .values({
        ...FROM_CARD,
        ...home,
        ...named(title),
        country: getCountry(card, language),
        generatedAt: new Date(),
        isPublished: false,
        outlineStatus: "completed",
        slug: await getAvailableCourseSlug(tx, { home: { organizationId }, language, title }),
      })
      .returning(),
  );

  const chapter = foundRow(
    await tx
      .insert(tables.chapters)
      .values({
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
      })
      .returning(),
  );

  await tx
    .insert(tables.courseChapters)
    .values({ chapterId: chapter.id, courseId: course.id, level: LEVEL, position: 0 });

  const lessons = withSlugs(listLawLessons({ card, language }), []);
  const icons = await findLawLessonIcons(card, tx);

  const saved =
    lessons.length === 0
      ? []
      : await tx
          .insert(tables.lessons)
          .values(
            lessons.map(({ covers, identityKey, minutes, slug, title: lessonTitle }, place) => ({
              ...FROM_CARD,
              ...home,
              ...named(lessonTitle),
              canDo: covers,
              description: covers,
              estimatedMinutes: minutes,
              homeChapterId: chapter.id,
              iconId: icons[place] ?? null,
              identityKey,
              level: LEVEL,
              slug,
            })),
          )
          .returning({ id: tables.lessons.id, identityKey: tables.lessons.identityKey });

  const idOf = new Map(saved.map(({ id, identityKey }) => [identityKey, id]));

  await saveSkills(tx, { home, idOf, lessons });

  const rows = lessons.flatMap(({ identityKey }, position) => {
    const lessonId = idOf.get(identityKey);
    return lessonId ? [{ chapterId: chapter.id, lessonId, position }] : [];
  });

  if (rows.length > 0) {
    await tx.insert(tables.chapterLessons).values(rows);
  }

  return course.id;
}

async function keepTraining(client: SystemDb, card: Requirement): Promise<string> {
  const version = getVersion(card);

  await client
    .insert(tables.teamsTrainings)
    .values([{ cardId: card.id, mark: getMark(card), title: card.name.en, version }])
    .onConflictDoNothing();

  const { id } = foundRow(
    await client.query.teamsTrainings.findFirst({ where: { cardId: card.id } }),
  );

  await client
    .update(tables.teamsTrainings)
    .set({ version })
    .where(matching.teamsTrainings({ id, version: { lt: version } }));

  return id;
}

async function keepOutline(tx: TransactionClient, outline: Outline): Promise<number> {
  const { card, language, organizationId } = outline;
  await lockCourseHome({ homeId: organizationId, transaction: tx });

  const client = systemDb(tx, organizationId);
  const trainingId = await keepTraining(client, card);
  const existing = await client.query.teamsEditions.findFirst({ where: { language, trainingId } });

  if (existing) {
    return 0;
  }

  const courseId = await saveOutline(tx, outline);
  await client.insert(tables.teamsEditions).values({ courseId, language, trainingId });
  return 1;
}

async function listMissing(
  tx: TransactionClient,
  { cards, organizationId }: { cards: readonly Requirement[]; organizationId: string },
): Promise<Outline[]> {
  const kept = await systemDb(tx, organizationId).query.teamsTrainings.findMany({
    where: { cardId: { in: cards.map(({ id }) => id) } },
    with: { editions: { columns: { language: true } } },
  });

  return cards.flatMap((card) => {
    const training = kept.find(({ cardId }) => cardId === card.id);
    const has = new Set(training?.editions.map(({ language }) => language));
    const isBehind = training && training.version < getVersion(card);

    return listCourseLanguages(card)
      .filter((language) => isBehind || !has.has(language))
      .map((language) => ({ card, language, organizationId }));
  });
}

/** For a write that can't wait for the day's round. It answers how many languages it added. */
export async function nameLawCourses(
  tx: TransactionClient,
  { cardIds, organizationId }: { cardIds: readonly string[]; organizationId: string },
): Promise<number> {
  const cards = lawCourses.filter(({ id }) => cardIds.includes(id));
  const missing = await listMissing(tx, { cards, organizationId });
  let outlined = 0;

  await inTurn(missing, async (outline) => {
    outlined += await keepOutline(tx, outline);
  });

  return outlined;
}

export type KeptTrainings = { opened: number; outlined: number };

/**
 * It writes no lesson and calls no model. Asked again, it adds only what's new: a card, a language, a course
 * whose last lesson was just written.
 */
export async function keepOurTrainings({
  cards = lawCourses,
}: { cards?: readonly Requirement[] } = {}): Promise<KeptTrainings> {
  const organizationId = await findOurCompany();

  if (!organizationId) {
    return { opened: 0, outlined: 0 };
  }

  const missing = await listMissing(db, { cards, organizationId });

  // One write for each language, so a slow one never undoes the others.
  const outlined = await missing.reduce<Promise<number>>(async (earlier, outline) => {
    const before = await earlier;
    return before + (await db.transaction((tx) => keepOutline(tx, outline)));
  }, Promise.resolve(0));

  return { opened: await settleLaws(), outlined };
}
