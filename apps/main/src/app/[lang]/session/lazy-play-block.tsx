"use client";

import dynamic from "next/dynamic";

/** Only an instrument course's blocks are sets, so its screens and sounds load only for those. */
export const LazyPlayBlock = dynamic(() =>
  import("@zoonk/player/activities/play/play-block").then((mod) => mod.PlayBlock),
);
