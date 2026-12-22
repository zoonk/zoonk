"use client";

import { useFrameLearner } from "@/components/learner/learner-seed-provider";
import { BuddyArt } from "@zoonk/learn/buddies/buddy-art";
import { useLearnerSite } from "@zoonk/learner-web/components/learn/learner-site";
import { cn } from "@zoonk/ui/lib/utils";
import { Suspense } from "react";

const BUDDY_CLASS = "[--buddy-height:8rem]";

function LearnerBuddy() {
  const learner = useFrameLearner();

  if (learner.status === "not-loaded") {
    return <span aria-hidden="true" className={cn(BUDDY_CLASS, "block h-(--buddy-height)")} />;
  }

  return (
    <BuddyArt
      buddy={learner.status === "ready" ? learner.summary.buddy : null}
      className={BUDDY_CLASS}
      expression="think"
      fit="ink"
    />
  );
}

/** The learner's buddy, puzzled; the same room stays empty until it's known which buddy. */
export function NotFoundBuddy() {
  return (
    <Suspense
      fallback={<span aria-hidden="true" className={cn(BUDDY_CLASS, "block h-(--buddy-height)")} />}
    >
      <LearnerBuddy />
    </Suspense>
  );
}

/** The app's own way to look for what the missing page was. */
export function SiteNotFoundSearch() {
  const { notFoundSearch: Search } = useLearnerSite();
  return Search ? <Search /> : null;
}
