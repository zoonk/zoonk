"use client";

import { BuddyArt } from "@zoonk/learn/buddies/buddy-art";
import { useFrameLearner } from "../learner/learner-seed-provider";
import { NOT_FOUND_BUDDY_CLASS, NotFoundBuddyRoom } from "./not-found-buddy-room";

export function LearnerNotFoundBuddy() {
  const learner = useFrameLearner();

  if (learner.status === "not-loaded") {
    return <NotFoundBuddyRoom />;
  }

  return (
    <BuddyArt
      buddy={learner.status === "ready" ? learner.summary.buddy : null}
      className={NOT_FOUND_BUDDY_CLASS}
      expression="think"
      fit="ink"
    />
  );
}
