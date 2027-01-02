"use client";

import dynamic from "next/dynamic";

export const LazyBuddyDialog = dynamic(() =>
  import("./buddy-dialog").then((module) => module.BuddyDialog),
);
