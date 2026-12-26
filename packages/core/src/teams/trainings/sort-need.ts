import "server-only";
import { type SortedNeed, sortTeamNeed } from "@zoonk/ai/tasks/teams/sort-team-need";
import { db, sql } from "@zoonk/db";
import { mapJsonStrings } from "@zoonk/utils/json";
import { DEFAULT_LOCALE, type SupportedLocale, isValidLocale } from "@zoonk/utils/locale";
import { dropNullCharacters } from "@zoonk/utils/string";
import { z } from "zod";
import { countOnceToday } from "../../brands/_utils/daily-count";
import { listCompanyLaws } from "../../requirements/company-laws";
import { isTaughtHere } from "../../requirements/course-hours";
import { findCompanyId } from "../access/find-company";
import { systemDb } from "../access/system-db";
import { type TeamsActor, getTeamsActor, holdsNeed } from "../access/teams-actor";
import { NOT_FOUND, type TeamsAnswer } from "../access/teams-answer";
import { readPlacedCompany, toRequirementFacts } from "../required/law-facts";
import { findOurTrainings } from "../required/our-trainings";
import { type LibraryChapter, findLibraryChapters } from "./find-library-chapters";

const MAX_WORDS = 2000;
/** A fraction of a cent each, on us. Nobody types this many in a day. */
const SENTENCES_A_DAY = 100;

const inputSchema = z.strictObject({
  hasDocuments: z.boolean(),
  words: z.string().trim().min(1).max(MAX_WORDS),
});

export type Sorted = {
  chapters: LibraryChapter[];
  language: SupportedLocale | null;
  law: { cardId: string; title: string } | null;
  title: string;
  way: SortedNeed["way"];
};

async function listLaws(organizationId: string) {
  const company = await readPlacedCompany(systemDb(db, organizationId));
  const [main = DEFAULT_LOCALE] = company.languages;
  const language = isValidLocale(main) ? main : DEFAULT_LOCALE;
  const written = await findOurTrainings();

  const facts = toRequirementFacts(company);

  // Without its state, one on each subject is enough: that law's page asks for it and goes on to the right one.
  const bySubject = Map.groupBy(listCompanyLaws(facts), ({ card }) => card.subject);

  const laws = [...bySubject.values()]
    .map((some) => some.toSorted((a, b) => b.card.places.length - a.card.places.length)[0])
    .flatMap((law) =>
      law && isTaughtHere(law.card, facts) && written.has(law.card.id)
        ? [{ cardId: law.card.id, title: law.card.name[language] ?? law.card.name.en }]
        : [],
    );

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
 * It writes nothing: the page shows what it chose, the other ways, and what each costs. It answers somebody
 * who's waiting, so an action calls it, never a page.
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

  if (!(await claimSentence(actor))) {
    return { reason: "tooMany", status: "refused" };
  }

  const { hasDocuments, words } = parsed.data;
  const { language, laws } = await listLaws(organizationId);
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

  const picked = data.chapters.flatMap((index) => chapters[index] ?? []);
  const [first] = picked;

  return {
    data: {
      // One course at a time: a training names one, and its chapters come from it.
      chapters: picked.filter(({ course }) => course.id === first?.course.id),
      language: data.language,
      law: data.law === null ? null : (laws[data.law] ?? null),
      title: data.title,
      way: hasDocuments && data.way !== "conversation" ? "own" : data.way,
    },
    status: "ready",
  };
}
