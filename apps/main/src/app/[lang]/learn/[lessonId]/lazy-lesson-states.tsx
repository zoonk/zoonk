"use client";

import dynamic from "next/dynamic";

export const LazyLessonWaiting = dynamic(() =>
  import("./lesson-waiting").then((mod) => mod.LessonWaiting),
);

export const LazyGuestLessonPlayer = dynamic(() =>
  import("./guest-lesson-player").then((mod) => mod.GuestLessonPlayer),
);

export const LazyLessonGuestGate = dynamic(() =>
  import("./lesson-guest-gate").then((mod) => mod.LessonGuestGate),
);

export const LazyWaitLessonPlayer = dynamic(() =>
  import("./wait-lesson-player").then((mod) => mod.WaitLessonPlayer),
);
