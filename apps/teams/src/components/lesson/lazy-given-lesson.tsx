"use client";

import dynamic from "next/dynamic";

export const LazyGivenLesson = dynamic(() =>
  import("./given-lesson-player").then((module) => module.GivenLessonPlayer),
);
