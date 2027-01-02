"use client";

import { DayNow } from "./day-now";
import { type OwnStudent } from "./own-student";
import { PickBuddyDoor } from "./pick-buddy-door";
import { isTeen } from "./student-ages";

/** A student's Today: what's now, what's next as pictures, and nothing about what they owe. */
export function StudentDay({
  hasLessons,
  me: { age, buddy, personId },
  ...shown
}: Omit<React.ComponentProps<typeof DayNow>, "after" | "first" | "isOlder" | "isSubject"> & {
  me: Pick<OwnStudent, "age" | "buddy" | "personId">;
}) {
  const isOlder = isTeen(age);

  return (
    <DayNow
      first={hasLessons && !buddy && !isOlder && <PickBuddyDoor personId={personId} />}
      hasLessons={hasLessons}
      isOlder={isOlder}
      {...shown}
    />
  );
}
