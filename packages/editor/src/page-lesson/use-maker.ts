"use client";

import { type LessonDraft } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { type EditedPageLesson } from "@zoonk/core/brands/lesson-drafts/get-lesson-draft";
import { useEffect, useEffectEvent, useState } from "react";
import { END } from "./lesson-strip";
import { type AddedKind, newScreen, placeScreens } from "./new-screen";
import { type Published, useDraftPublish } from "./use-draft-publish";
import { useFilesOnPage } from "./use-files-on-page";
import { putPicture, useLessonFiles } from "./use-lesson-files";
import { usePlace, useScreenMoves } from "./use-lesson-place";
import { usePhotoCover } from "./use-photo-cover";
import { usePictures } from "./use-pictures";
import { type KeptDraft, type WrittenDraft, useSavedDraft } from "./use-saved-draft";

export type MakerProps = {
  lesson: EditedPageLesson & { draft: LessonDraft };
  /** Whether it says something its page doesn't, each time that changes. */
  onChanged: (isChanged: boolean) => void;
  /** For a lesson that goes live with its course: leaves it there, saved, instead of publishing it. */
  onDone?: () => void;
  onPublished: (published: Published) => void;
  /** Goes to where the lesson is played as a visitor does. Everything written is saved by then. */
  onTry: () => void;
  /** Opens at the first thing it lacks, and says what, as a press to publish does. */
  opensAtMissing?: boolean;
  /** What someone picked before the lesson had an address of its own, given once. */
  takeFiles?: () => readonly File[];
};

/** One lesson being written: its words, its pictures, where someone is in it and its way out. */
export function useMaker({
  lesson,
  onPublished,
  opensAtMissing = false,
  started,
  takeFiles,
}: Pick<MakerProps, "lesson" | "onPublished" | "opensAtMissing" | "takeFiles"> & {
  started: KeptDraft;
}) {
  const { canEdit, course, id, isTranslation } = lesson;
  // A course has one cover, which its own screen picks, and a translation stands under its original's.
  const hasCover = !isTranslation && !course?.isSeries;

  const pictures = usePictures({
    onAdded: (at, pictureId) => written.update((now) => putPicture(now, { pictureId, place: at })),
    saved: lesson.pictures,
  });

  const written: WrittenDraft = useSavedDraft({ id, onPictures: pictures.add, started });
  const place = usePlace(id, written.draft);
  const { go, index } = place;
  const screen = written.draft.screens[index];
  const after = screen?.id ?? null;
  const files = useLessonFiles({ onAdded: go, pictures, written });
  const [isPicking, setIsPicking] = useState(false);

  const publish = useDraftPublish({
    hasCover,
    id,
    onMissing: ({ field, screenId }) => {
      if (field === "cover") {
        setIsPicking(true);
      } else if (screenId ?? field.startsWith("action")) {
        go(screenId ?? END);
      }
    },
    onPublished,
    written,
  });

  function takeHere(more: readonly File[]) {
    const isEmpty = screen?.type === "picture" && !pictures.at(screen.id, screen.pictureId).picture;

    if (canEdit && more.length > 0) {
      files.take(more, isEmpty ? { place: screen.id } : { after });
    }
  }

  const takeFirst = useEffectEvent(() => takeHere(takeFiles?.() ?? []));
  useEffect(() => takeFirst(), []);

  const askFirst = useEffectEvent(() => {
    // One nobody started has nothing to point at.
    if (opensAtMissing && written.draft.screens.length > 0) {
      publish.askMissing();
    }
  });

  useEffect(() => askFirst(), []);
  useFilesOnPage(takeHere);

  return {
    add: (type: AddedKind) => {
      const added = newScreen(type);

      written.update((now) => ({
        ...now,
        screens: placeScreens({ added: [added], after, screens: now.screens }),
      }));

      go(added.id);
    },
    after,
    cover: { ...usePhotoCover({ canEdit, pictures, written }), hasCover, isPicking, setIsPicking },
    files,
    moves: useScreenMoves({ place, written }),
    pictures,
    place,
    publish,
    screen,
    takeHere,
    written,
  };
}

export type MakerState = ReturnType<typeof useMaker>;
