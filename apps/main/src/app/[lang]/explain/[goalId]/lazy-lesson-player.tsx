"use client";

import dynamic from "next/dynamic";
import { importLessonPlayer } from "./lesson-player-code";

export const LazyLessonPlayer = dynamic(() =>
  importLessonPlayer(() => import("@/app/[lang]/learn/[lessonId]/lesson-player-client")).then(
    (mod) => mod.LessonPlayerClient,
  ),
);
