"use client";

import { useFrameLearner } from "@/components/learner/learner-seed-provider";
import { BuddyScreenSkeleton } from "@zoonk/learn/buddies/buddy-screen";
import { Suspense } from "react";

function FrameBuddySkeleton() {
  const learner = useFrameLearner();
  const summary = learner.status === "ready" ? learner.summary : null;

  return (
    <BuddyScreenSkeleton
      buddy={summary?.buddy ?? null}
      canAsk={learner.status !== "visitor" && !summary?.identity.isAnonymous}
    />
  );
}

/** Once the frame has read the learner, their own buddy's box holds the place of the one it draws. */
export function BuddySkeleton() {
  return (
    <Suspense fallback={<BuddyScreenSkeleton buddy={null} canAsk />}>
      <FrameBuddySkeleton />
    </Suspense>
  );
}
