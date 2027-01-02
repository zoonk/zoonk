"use client";

import dynamic from "next/dynamic";

export const LazyRoom = dynamic(() => import("./room-screen").then((module) => module.RoomScreen));

export const LazyShowLesson = dynamic(() =>
  import("./show-lesson").then((module) => module.ShowLesson),
);
