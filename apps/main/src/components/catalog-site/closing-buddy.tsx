"use client";

import { Buddy, type BuddyExpression } from "@zoonk/ui/components/buddy";
import { type BuddyKind } from "@zoonk/utils/buddy";

/**
 * Zu on a course page's closing box, with a new learner's white belt. Drawn on the server all the
 * same; as a Client Component, the page's payload names it instead of carrying its whole drawing.
 * Course pages already load the buddy's code; the home page doesn't, so its closing stays a server
 * drawing.
 */
export function ClosingBuddy({ kind, mood }: { kind: BuddyKind; mood: BuddyExpression }) {
  return (
    <Buddy
      aria-hidden="true"
      beltColor="white"
      className="st-zu"
      energy={null}
      expression={mood}
      fit="ink"
      kind={kind}
    />
  );
}
