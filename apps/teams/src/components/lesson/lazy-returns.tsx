"use client";

import dynamic from "next/dynamic";

export const LazyReturns = dynamic(() =>
  import("./returns-player").then((module) => module.ReturnsPlayer),
);
