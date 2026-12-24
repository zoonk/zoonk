import "server-only";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { type ReadySituation } from "../../practice/ready/ready-situation";
import { READY_SITUATIONS, getReadyPage } from "../../practice/ready/ready-situations";
import { findRequirement } from "../../requirements/requirements";
import { loadLibraryChapters } from "../trainings/find-library-chapters";
import { type OurLesson, listOurLessons } from "./our-lessons";
import { type Tried } from "./tried";

export type TriedLesson = Omit<OurLesson, "minutes"> & { minutes: number | null };

type SeenPage = Pick<ReadySituation["page"], "goals" | "opening" | "person" | "title" | "wants"> & {
  /** What happened, unless their first message says it. */
  story: string | null;
};

/** What `/start` shows for a sentence. It reads and never writes, so opening the page again costs nothing. */
export type SeenTry =
  | { kind: "course"; lessons: TriedLesson[]; source: "law" | "library" | "plan"; title: string }
  | { kind: "language"; language: SupportedLocale }
  | { kind: "practice"; page: SeenPage; readyId: string };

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
        page: { goals, opening, person, story: ready.openingTells ? null : story, title, wants },
        readyId: ready.id,
      };
    }
    case "law": {
      const card = findRequirement(tried.cardId);

      return (
        card && {
          kind: "course",
          lessons:
            (await listOurLessons({ cardId: card.id, locale })) ??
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
