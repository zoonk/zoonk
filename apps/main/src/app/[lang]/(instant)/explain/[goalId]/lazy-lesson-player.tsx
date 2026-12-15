"use client";

import dynamic from "next/dynamic";
import { Suspense } from "react";
import { importLessonPlayer } from "./lesson-player-code";

export const LazyLessonPlayer = dynamic(() =>
  importLessonPlayer(
    () => import("@/app/[lang]/(instant)/learn/[lessonId]/lesson-player-client"),
  ).then((mod) => mod.LessonPlayerClient),
);

function Empty() {
  return null;
}

/** Next emits low-priority script preloads in the HTML, before the links hydrate. */
const Preload = dynamic(() =>
  importLessonPlayer(
    () => import("@/app/[lang]/(instant)/learn/[lessonId]/lesson-player-client"),
  ).then(
    () => Empty,
    () => Empty,
  ),
);

export function LessonPlayerPreload() {
  return (
    <Suspense>
      <Preload />
    </Suspense>
  );
}
