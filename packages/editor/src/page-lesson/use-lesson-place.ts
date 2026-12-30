"use client";

import { type LessonDraft } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { tabStorage } from "@zoonk/learn/_utils/device-storage";
import { closeToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { END } from "./lesson-strip";
import { type WrittenDraft } from "./use-saved-draft";

const toPlaceKey = (id: string) => `page-lesson-place:${id}`;

/** Where someone is in the lesson, which this tab keeps while they try it. */
export function usePlace(id: string, { screens }: LessonDraft) {
  const [picked, setPicked] = useState(() => tabStorage.get(toPlaceKey(id)));
  const isThere = picked === END || screens.some((screen) => screen.id === picked);
  const current = isThere && picked && screens.length > 0 ? picked : (screens[0]?.id ?? END);

  return {
    current,
    go: (place: string) => {
      tabStorage.set(toPlaceKey(id), place);
      setPicked(place);
    },
    index: screens.findIndex((screen) => screen.id === current),
  };
}

type Place = ReturnType<typeof usePlace>;

export function useScreenMoves({ place, written }: { place: Place; written: WrittenDraft }) {
  const t = useExtracted();
  const removed = useRef<string | null>(null);
  const { draft, update } = written;
  const { screens } = draft;

  function move(id: string, by: -1 | 1) {
    update((now) => {
      const from = now.screens.findIndex((screen) => screen.id === id);
      const screen = now.screens[from];

      return screen
        ? { ...now, screens: now.screens.toSpliced(from, 1).toSpliced(from + by, 0, screen) }
        : now;
    });
  }

  function remove(id: string) {
    const from = screens.findIndex((screen) => screen.id === id);
    const screen = screens[from];

    if (!screen) {
      return;
    }

    const next = screens[from + 1] ?? screens[from - 1];
    update((now) => ({ ...now, screens: now.screens.filter((row) => row.id !== id) }));
    place.go(next?.id ?? END);

    removed.current = showSuccessToast(t("Taken out"), {
      label: t("Undo"),
      onClick: () => {
        update((now) => ({ ...now, screens: now.screens.toSpliced(from, 0, screen) }));
        place.go(id);
      },
    });
  }

  useEffect(
    () => () => {
      if (removed.current) {
        closeToast(removed.current);
      }
    },
    [],
  );

  return {
    move,
    remove,
    reorder: (ids: readonly string[]) =>
      update((now) => ({
        ...now,
        screens: [
          ...ids.flatMap((id) => now.screens.find((screen) => screen.id === id) ?? []),
          ...now.screens.filter(({ id }) => !ids.includes(id)),
        ],
      })),
  };
}
