"use client";

import { useEffect, useRef, useState } from "react";
import { type DeckSlide, type LessonMindMap, findOpenSlide, listOpenSlides } from "./mind-map-deck";

/** "gone" is permanent for this deck. Null is a read failure that can be retried. */
export type LoadLessonMaps = (chapterId: string) => Promise<LessonMindMap[] | "gone" | null>;

export type ChapterLessons = Readonly<Record<string, LessonMindMap[] | "failed" | "gone">>;

async function readLessonMaps({
  chapterId,
  load,
  onRead,
}: {
  chapterId: string;
  load: LoadLessonMaps;
  onRead: (update: (current: ChapterLessons) => ChapterLessons) => void;
}) {
  const lessons = await load(chapterId).catch(() => null);
  onRead((current) => ({ ...current, [chapterId]: lessons ?? "failed" }));
}

/**
 * Lesson maps come a chapter at a time: the shown map's chapter and the ones a turn away are read
 * as the learner gets near them, so the next map is there when they turn to it.
 */
export function useChapterLessons({
  deck,
  index,
  load,
  loaded,
  review,
}: {
  deck: readonly DeckSlide[];
  index: number;
  load: LoadLessonMaps;
  loaded: ChapterLessons;
  review: boolean;
}) {
  const [lessons, setLessons] = useState(loaded);
  const asked = useRef(new Set(Object.keys(loaded)));

  const open = review ? listOpenSlides({ deck, lessons }) : deck.map((_, position) => position);
  const shown = findOpenSlide({ index, open });
  const position = shown === null ? -1 : open.indexOf(shown);

  const near = open
    .slice(Math.max(0, position - 1), position + 2)
    .flatMap((neighbor) => deck[neighbor] ?? [])
    .flatMap((slide) => (slide.kind === "lesson" ? [slide.chapterId] : []));

  const nearKey = [...new Set(near)].join(",");

  useEffect(() => {
    nearKey
      .split(",")
      .filter((chapterId) => chapterId && !asked.current.has(chapterId))
      .forEach((chapterId) => {
        asked.current.add(chapterId);
        void readLessonMaps({ chapterId, load, onRead: setLessons });
      });
  }, [load, nearKey]);

  return {
    index: shown,
    lessons,
    open,
    position,
    retry: (chapterId: string) => {
      setLessons(({ [chapterId]: _failed, ...others }) => others);
      void readLessonMaps({ chapterId, load, onRead: setLessons });
    },
  };
}
