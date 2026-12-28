"use client";

import dynamic from "next/dynamic";
import { Suspense } from "react";
import { useLearnerSite } from "./learner-site";
import { NotFoundBuddyRoom } from "./not-found-buddy-room";

/** Every page holds what it shows when it's missing, so the drawing loads only once it is. */
const LearnerNotFoundBuddy = dynamic(() =>
  import("./not-found-buddy").then((module) => module.LearnerNotFoundBuddy),
);

/** The learner's buddy, puzzled; the same room stays empty until it's known which buddy. */
export function NotFoundBuddy() {
  return (
    <Suspense fallback={<NotFoundBuddyRoom />}>
      <LearnerNotFoundBuddy />
    </Suspense>
  );
}

/** The app's own way to look for what the missing page was. */
export function SiteNotFoundSearch() {
  const { notFoundSearch: Search } = useLearnerSite();
  return Search ? <Search /> : null;
}
