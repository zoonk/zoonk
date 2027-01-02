"use client";

import dynamic from "next/dynamic";

export const LazyStudentLesson = dynamic(() =>
  import("./student-lesson-player").then((module) => module.StudentLessonPlayer),
);
