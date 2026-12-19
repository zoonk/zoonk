"use client";

import dynamic from "next/dynamic";

export const DemoLesson = dynamic(() =>
  import("./demo-lesson").then((module) => module.DemoLesson),
);
