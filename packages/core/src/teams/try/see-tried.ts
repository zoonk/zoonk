import "server-only";
import { prisma } from "@zoonk/db";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { type ReadySituation } from "../../practice/ready/ready-situation";
import { READY_SITUATIONS, getReadyPage } from "../../practice/ready/ready-situations";
import { findRequirement } from "../../requirements/requirements";
import { systemDb } from "../access/system-db";
import { loadLibraryChapters } from "../trainings/find-library-chapters";
import { getEdition } from "../trainings/get-edition";
import { type Tried } from "./tried";
import { findVisitorPlace } from "./visitor";

export type TriedLesson = {
  /** Null while nobody wrote it: it has a name and nothing to open. */
  id: string | null;
  minutes: number | null;
  title: string;
};

type SeenPage = Pick<
  ReadySituation["page"],
  "goals" | "opening" | "person" | "story" | "title" | "wants"
>;

/** What `/start` shows for a sentence. It reads and never writes, so opening the page again costs nothing. */
export type SeenTry =
  | { kind: "course"; lessons: TriedLesson[]; source: "law" | "library" | "plan"; title: string }
  | { kind: "language"; language: SupportedLocale }
  | { kind: "practice"; page: SeenPage; readyId: string };

async function findOurLessons({
  cardId,
  locale,
}: {
  cardId: string;
  locale: SupportedLocale;
}): Promise<TriedLesson[] | null> {
  const organizationId = await findVisitorPlace();

  const training = organizationId
    ? await systemDb(prisma, organizationId).teamsTraining.findFirst({
        where: { cardId, state: "ready" },
      })
    : null;

  const edition =
    training && organizationId
      ? await getEdition({ language: locale, organizationId, trainingId: training.id })
      : null;

  return edition && edition.lessons.length > 0
    ? edition.lessons.map(({ id, isWritten, minutes, title }) => ({
        id: isWritten ? id : null,
        minutes,
        title,
      }))
    : null;
}

/** Null for something that isn't there anymore, or that somebody made up. */
export async function seeTried({
  locale,
  tried,
}: {
  locale: SupportedLocale;
  tried: Tried;
}): Promise<SeenTry | null> {
  switch (tried.kind) {
    case "practice": {
      const ready = READY_SITUATIONS.find(({ id }) => id === tried.readyId);

      if (!ready) {
        return null;
      }

      // Their secret, their limit and what makes it worse stay here: the page is read by whoever practices.
      const { goals, opening, person, story, title, wants } = getReadyPage(ready, locale).page;

      return {
        kind: "practice",
        page: { goals, opening, person, story, title, wants },
        readyId: ready.id,
      };
    }
    case "law": {
      const card = findRequirement(tried.cardId);

      return (
        card && {
          kind: "course",
          lessons:
            (await findOurLessons({ cardId: card.id, locale })) ??
            card.lessons.map(({ title }) => ({
              id: null,
              minutes: null,
              title: title[locale] ?? title.en,
            })),
          source: "law",
          title: card.name[locale] ?? card.name.en,
        }
      );
    }
    case "library": {
      const { chapterIds, courseId, title } = tried;
      const chapters = await loadLibraryChapters({ chapterIds, courseIds: [] });
      const theirs = chapters.filter(({ course }) => course.id === courseId);

      return theirs.length === 0
        ? null
        : {
            kind: "course",
            lessons: theirs.flatMap(({ lessons }) =>
              lessons.map(({ id, isWritten, minutes, title: name }) => ({
                id: isWritten ? id : null,
                minutes,
                title: name,
              })),
            ),
            source: "library",
            title,
          };
    }
    case "plan":
      return {
        kind: "course",
        lessons: tried.lessons.map((title) => ({ id: null, minutes: null, title })),
        source: "plan",
        title: tried.title,
      };
    case "language":
      return tried;
    default:
      return tried satisfies never;
  }
}
