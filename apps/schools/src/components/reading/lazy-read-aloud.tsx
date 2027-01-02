"use client";

import dynamic from "next/dynamic";

export const LazyReadAloud = dynamic(() =>
  import("./read-aloud").then((module) => module.ReadAloud),
);
