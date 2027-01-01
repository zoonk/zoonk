import "server-only";
import { type SortedNeed, sortTeamNeed } from "@zoonk/ai/tasks/teams/sort-team-need";
import { db, foundRow, sql } from "@zoonk/db";
import { mapJsonStrings } from "@zoonk/utils/json";
import { DEFAULT_LOCALE, type SupportedLocale, isValidLocale } from "@zoonk/utils/locale";
import { dropNullCharacters } from "@zoonk/utils/string";
import { z } from "zod";
import { countOnceToday } from "../../brands/_utils/daily-count";
import { isTaughtHere } from "../../requirements/course-hours";
import { isLawIn, readLawName } from "../../requirements/laws-here";
import { lawCards } from "../../requirements/requirements";
import { findCompanyId } from "../access/find-company";
import { type SystemDb, systemDb } from "../access/system-db";
import { type TeamsActor, getTeamsActor, holdsNeed } from "../access/teams-actor";
import { NOT_FOUND, type TeamsAnswer } from "../access/teams-answer";
import { type LawCourse, findLawCourses } from "../library/find-law-courses";
import { type Fit, toLibraryFit } from "../library/fit";
import { toPlace, toReader } from "../required/law-reader";
import { findOurTrainings } from "../required/our-trainings";
import { findLibraryChapters } from "./find-library-chapters";

const MAX_WORDS = 2000;
/** A fraction of a cent each, on us. Nobody types this many in a day. */
const SENTENCES_A_DAY = 100;

const inputSchema = z.strictObject({
  hasDocuments: z.boolean(),
  words: z.string().trim().min(1).max(MAX_WORDS),
});

export type Sorted = {
  language: SupportedLocale | null;
  law: Pick<LawCourse, "cardId" | "title" | "trainingId"> | null;
  /** The course of ours it is, or the company's own once it has that one. */
  library: Fit | null;
  title: string;
  way: SortedNeed["way"];
};

/** Whoever may not put one on the list only gets what's there, since the page that adds one isn't theirs. */
async function listLaws(client: SystemDb, { mayAdd }: { mayAdd: boolean }) {
  const [company, written, trainings] = await Promise.all([
    client.query.teamsCompanies.findFirst().then(foundRow),
    findOurTrainings(),
    client.query.teamsTrainings.findMany({
      columns: { cardId: true, id: true, lawPlace: true, lawSchedule: true },
      where: { cardId: { isNotNull: true }, state: { ne: "retired" } },
    }),
  ]);

  const [main = DEFAULT_LOCALE] = company.languages;
  const language = isValidLocale(main) ? main : DEFAULT_LOCALE;
  const place = toPlace(company);
  const here = lawCards.filter((card) => isLawIn(card, place));

  const eligible = here.flatMap((card) => {
    const training = trainings.find(({ cardId }) => cardId === card.id) ?? null;
    const isOurs = isTaughtHere(card, toReader(company, { card, training }));

    return isOurs && written.has(card.id) && (mayAdd || training)
      ? [{ card, trainingId: training?.id ?? null }]
      : [];
  });

  // One on each subject is enough: the one they have, or any, whose page asks for their state and goes on to the right one.
  const laws = [...Map.groupBy(eligible, ({ card }) => card.subject).values()].flatMap((some) => {
    const [first] = some.toSorted(
      (a, b) =>
        Number(b.trainingId !== null) - Number(a.trainingId !== null) ||
        b.card.places.length - a.card.places.length,
    );

    if (!first) {
      return [];
    }

    const { card, trainingId } = first;
    const name = readLawName(card, place);
    return [{ cardId: card.id, title: name[language] ?? name.en, trainingId }];
  });

  return { language, laws };
}

/** Taken before the work, one press at a time, so many sent at once can't all be the last. */
function claimSentence({ userId }: TeamsActor): Promise<boolean> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT 1 FROM users WHERE id = ${userId}::uuid FOR NO KEY UPDATE`);
    return countOnceToday(tx, { key: `teams-sentences:${userId}`, limit: SENTENCES_A_DAY });
  });
}

/**
 * It writes nothing: the page shows what it chose, the other ways, and what each costs. Words that say a law's course
 * by themselves ask no model. It answers somebody who's waiting, so an action calls it, never a page.
 */
export async function sortNeed({
  company,
  input,
}: {
  company: string;
  input: z.input<typeof inputSchema>;
}): Promise<TeamsAnswer<Sorted>> {
  const organizationId = await findCompanyId(db, company);

  if (!organizationId) {
    return NOT_FOUND;
  }

  const actor = await getTeamsActor({ organizationId });

  if (actor.status !== "ready") {
    return actor;
  }

  if (!holdsNeed(actor, "writes")) {
    return { status: "forbidden" };
  }

  const parsed = inputSchema.safeParse(mapJsonStrings(input, dropNullCharacters));

  if (!parsed.success) {
    return { message: z.prettifyError(parsed.error), status: "invalid" };
  }

  const { hasDocuments, words } = parsed.data;
  const client = systemDb(db, organizationId);
  const mayAdd = holdsNeed(actor, "runs");
  const [said] = hasDocuments ? [] : await findLawCourses(client, { isSure: true, mayAdd, words });

  if (said) {
    return {
      data: { language: null, law: said, library: null, title: said.title, way: "law" },
      status: "ready",
    };
  }

  if (!(await claimSentence(actor))) {
    return { reason: "tooMany", status: "refused" };
  }

  const { language, laws } = await listLaws(client, { mayAdd });
  const chapters = hasDocuments ? [] : await findLibraryChapters({ language, words });

  const { data } = await sortTeamNeed({
    analytics: { contentScope: "personal", distinctId: actor.userId },
    chapters: chapters.map(({ course, lessons, title }) => ({
      course: course.title,
      lessons: lessons.map((lesson) => lesson.title),
      title,
    })),
    language,
    laws: hasDocuments ? [] : laws.map(({ title }) => title),
    need: words,
  });

  const way = hasDocuments && data.way !== "conversation" ? "own" : data.way;
  const [chapter] = data.chapters.flatMap((index) => chapters[index] ?? []);

  return {
    data: {
      language: data.language,
      law: data.law === null ? null : (laws[data.law] ?? null),
      library:
        way === "library" && chapter
          ? await toLibraryFit(client, { chapter, isWhole: true })
          : null,
      title: data.title,
      way,
    },
    status: "ready",
  };
}
