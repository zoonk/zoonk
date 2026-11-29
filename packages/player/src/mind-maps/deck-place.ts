"use client";

import {
  type MindMapTab,
  buildStudyHref,
  withMindMapPlace,
} from "@zoonk/learn/mind-maps/_utils/mind-map-urls";
import { keepMindMapPlace } from "@zoonk/learn/mind-maps/mind-map-resume";
import { useEffect, useEffectEvent, useState } from "react";
import { type ScreenTurn } from "../components/screen-turn";
import { type DeckSlide, findOpenSlide, listOpenSlides } from "./mind-map-deck";
import { type ChapterLessons, type LoadLessonMaps, useChapterLessons } from "./use-chapter-lessons";

/** A library tab's deck, or the deck of a review block on the day's list. */
export type MindMapDeckSource =
  | { goalId: string; kind: "library"; view: MindMapTab }
  | { blockId: string; kind: "review" };

/**
 * Keeps where the learner is: in the address for a reload, and for the next time they study. On
 * a library deck's last map the deck is finished, so the next time starts from the first; a review
 * is finished by its block.
 */
export function useKeptPlace({
  chapterId,
  isLast,
  lessonId,
  source,
}: {
  chapterId: string;
  isLast: boolean;
  lessonId: string | null;
  source: MindMapDeckSource;
}) {
  const keep = useEffectEvent(
    (place: { chapterId: string; lessonId: string | null }, last: boolean) => {
      const here = new URL(globalThis.location.href);

      if (source.kind === "review") {
        keepMindMapPlace({ blockId: source.blockId }, place);
        globalThis.history.replaceState(null, "", withMindMapPlace({ address: here, place }));
        return;
      }

      here.search = buildStudyHref({ place, study: "", view: source.view });
      keepMindMapPlace({ goalId: source.goalId, view: source.view }, last ? null : place);
      globalThis.history.replaceState(null, "", here);
    },
  );

  useEffect(() => {
    keep({ chapterId, lessonId }, isLast);
  }, [chapterId, isLast, lessonId]);
}

type ReaderPlace = { index: number; turn: ScreenTurn | null };

/**
 * Where the learner is in the deck and how they turn. In a review, a map the server confirms gone
 * leaves the deck, so it never sits behind a Try again that can't work; the library shows it as no
 * longer available.
 */
export function useDeckTurns({
  deck,
  load,
  loaded,
  review,
  start,
}: {
  deck: readonly DeckSlide[];
  load: LoadLessonMaps;
  loaded: ChapterLessons;
  review: boolean;
  start: number;
}) {
  const [at, setAt] = useState<ReaderPlace>({ index: start, turn: null });
  const chapters = useChapterLessons({ deck, index: at.index, load, loaded });

  const open = review
    ? listOpenSlides({ deck, lessons: chapters.lessons })
    : deck.map((_, index) => index);

  const index = findOpenSlide({ index: at.index, open });
  const position = index === null ? -1 : open.indexOf(index);

  const turnTo = (to: number | undefined, turn: ScreenTurn) => {
    if (to === undefined || to === index) {
      return false;
    }

    setAt({ index: to, turn });
    return true;
  };

  return {
    chapters,
    count: open.length,
    index,
    isFirst: position <= 0,
    isLast: position === open.length - 1,
    next: () => turnTo(open[position + 1], "forward"),
    position,
    previous: () => turnTo(open[position - 1], "back"),
    restart: () => turnTo(open[0], "back"),
    turn: at.turn,
  };
}
