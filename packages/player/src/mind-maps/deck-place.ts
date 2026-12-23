import { type MindMapTab, buildStudyHref } from "@zoonk/learn/mind-maps/_utils/mind-map-urls";
import { keepMindMapPlace } from "@zoonk/learn/mind-maps/mind-map-resume";
import { useEffect, useEffectEvent, useState } from "react";
import { type ScreenTurn } from "../components/screen-turn";
import { type DeckSlide } from "./mind-map-deck";
import { type ChapterLessons, type LoadLessonMaps, useChapterLessons } from "./use-chapter-lessons";

export type MindMapDeckSource = { goalId: string; view: MindMapTab };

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

export function useDeckTurns({
  deck,
  load,
  loaded,
  start,
}: {
  deck: readonly DeckSlide[];
  load: LoadLessonMaps;
  loaded: ChapterLessons;
  start: number;
}) {
  const [at, setAt] = useState<ReaderPlace>({ index: start, turn: null });
  const chapters = useChapterLessons({ deck, index: at.index, load, loaded });

  const turnTo = (to: number, turn: ScreenTurn) => {
    if (to === at.index || !deck[to]) {
      return false;
    }

    setAt({ index: to, turn });
    return true;
  };

  return {
    chapters,
    index: at.index,
    isFirst: at.index === 0,
    isLast: at.index === deck.length - 1,
    next: () => turnTo(at.index + 1, "forward"),
    previous: () => turnTo(at.index - 1, "back"),
    restart: () => turnTo(0, "back"),
    turn: at.turn,
  };
}
