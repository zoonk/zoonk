"use client";

import dynamic from "next/dynamic";

export const LazyTrainingLesson = dynamic(() =>
  import("./training-lesson-player").then((module) => module.TrainingLessonPlayer),
);
