import "server-only";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { type LessonIcon } from "../../library/icons/lesson-icon-contract";
import { type ReadySituation } from "../../practice/ready/ready-situation";
import { READY_SITUATIONS, getReadyPage } from "../../practice/ready/ready-situations";
import { findRequirement } from "../../requirements/requirements";
import { readLawLessonPictures } from "../pictures/law-lesson-pictures";
import { readLessonPictures } from "../pictures/lesson-pictures";
import { loadLibraryChapters } from "../trainings/find-library-chapters";
import { type OurLesson, listOurLessons } from "./our-lessons";
import { type Tried } from "./tried";

type TriedLesson = Pick<OurLesson, "id" | "title"> & { picture: LessonIcon | null };

type SeenPage = Pick<
  ReadySituation["page"],
  "goals" | "opening" | "person" | "starts" | "title" | "wants"
> & { story: string | null };

/** It reads and never writes, so opening `/start` again costs nothing. */
export type SeenTry =
  | { cardId: string; kind: "course"; lessons: TriedLesson[]; source: "law"; title: string }
  | { kind: "course"; lessons: TriedLesson[]; source: "library" | "plan"; title: string }
  | { kind: "language"; language: SupportedLocale }
  | { kind: "practice"; page: SeenPage; readyId: string };

/** Each by its picture, once it's written. */
async function draw(lessons: readonly Pick<TriedLesson, "id" | "title">[]): Promise<TriedLesson[]> {
  const pictureOf = await readLessonPictures(lessons.flatMap(({ id }) => id ?? []));
  return lessons.map(({ id, title }) => ({ id, picture: id ? pictureOf(id) : null, title }));
}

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
      const { page } = getReadyPage(ready, locale);
      const { goals, opening, person, starts, story, title, wants } = page;

      return {
        kind: "practice",
        page: {
          goals,
          opening,
          person,
          starts,
          story: ready.openingTells ? null : story,
          title,
          wants,
        },
        readyId: ready.id,
      };
    }
    case "law": {
      const card = findRequirement(tried.cardId);

      if (!card) {
        return null;
      }

      const [ours, pictureOf] = await Promise.all([
        listOurLessons({ cardId: card.id, locale }),
        readLawLessonPictures(card),
      ]);

      const lessons =
        ours ?? card.lessons.map(({ title }) => ({ id: null, title: title[locale] ?? title.en }));

      return {
        cardId: card.id,
        kind: "course",
        lessons: lessons.map(({ id, title }, place) => ({ id, picture: pictureOf(place), title })),
        source: "law",
        title: card.name[locale] ?? card.name.en,
      };
    }
    case "library": {
      const { chapterIds, courseId, title } = tried;
      const chapters = await loadLibraryChapters({ chapterIds, courseIds: [] });
      const theirs = chapters.filter(({ course }) => course.id === courseId);

      return theirs.length === 0
        ? null
        : {
            kind: "course",
            lessons: await draw(
              theirs.flatMap(({ lessons }) =>
                lessons.map(({ id, isWritten, title: name }) => ({
                  id: isWritten ? id : null,
                  title: name,
                })),
              ),
            ),
            source: "library",
            title,
          };
    }
    case "plan":
      return {
        kind: "course",
        lessons: tried.lessons.map((title) => ({ id: null, picture: null, title })),
        source: "plan",
        title: tried.title,
      };
    case "language":
      return tried;
    default:
      return tried satisfies never;
  }
}
