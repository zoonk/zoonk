"use client";

import dynamic from "next/dynamic";
import { importLessonPlayer } from "./lesson-player-code";

export const LazyLessonPlayer = dynamic(() =>
  importLessonPlayer(() => import("@/app/[lang]/learn/[lessonId]/lesson-player-client")).then(
    (mod) => mod.LessonPlayerClient,
  ),
);

function Empty() {
  return null;
}

/** Next emits low-priority script preloads in the HTML, before the links hydrate. */
export const LessonPlayerPreload = dynamic(() =>
  importLessonPlayer(() => import("@/app/[lang]/learn/[lessonId]/lesson-player-client")).then(
    () => Empty,
    () => Empty,
  ),
);
