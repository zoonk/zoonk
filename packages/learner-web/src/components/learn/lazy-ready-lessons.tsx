"use client";

import dynamic from "next/dynamic";

/** For a page that offers the lessons in one of its states, so the others never load their sheet. */
export const LazyReadyLessons = dynamic(() =>
  import("./ready-lessons").then((mod) => mod.ReadyLessons),
);
