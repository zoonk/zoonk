"use client";

import { type ClassGoal } from "@zoonk/core/schools/goal/class-goal";
import { ClassGoalLine } from "../goal/class-goal-line";
import { DayNow } from "./day-now";
import { type OwnStudent } from "./own-student";
import { PickBuddyDoor } from "./pick-buddy-door";
import { isTeen } from "./student-ages";

/** A student's Today: what's now, what's next as pictures, and nothing about what they owe. */
export function StudentDay({
  goal,
  hasLessons,
  me: { age, buddy, personId },
  ...shown
}: Omit<React.ComponentProps<typeof DayNow>, "after" | "first" | "isOlder" | "isSubject"> & {
  goal: ClassGoal | null;
  me: Pick<OwnStudent, "age" | "buddy" | "personId">;
}) {
  const isOlder = isTeen(age);

  return (
    <div className="flex flex-col gap-9">
      <DayNow
        first={hasLessons && !buddy && !isOlder && <PickBuddyDoor personId={personId} />}
        hasLessons={hasLessons}
        isOlder={isOlder}
        {...shown}
      />
      {goal && <ClassGoalLine className="max-w-3xl" goal={goal} hasBuddies={!isOlder} isQuiet />}
    </div>
  );
}
