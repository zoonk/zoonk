"use client";

import { type BuddyLook } from "@zoonk/learn/buddies/buddy-picker";
import { useBuddyName } from "@zoonk/learn/buddies/use-buddy-name";
import { BuddyActor } from "@zoonk/ui/components/buddy-actor";
import { type BuddyKind } from "@zoonk/utils/buddy";
import { useOwnStudent } from "../student-app/own-student";

export type SchoolBuddy = { kind: BuddyKind; name: string | null };

/** Grown and awake for everybody: at school nothing about a buddy is earned or lost. */
export const SCHOOL_LOOK = { beltColor: "black", energy: null } as const satisfies BuddyLook;

/** A student's own buddy, by the name they gave it. */
export function OwnBuddy({
  buddy,
  ...props
}: { buddy: SchoolBuddy } & Pick<
  React.ComponentProps<typeof BuddyActor>,
  "className" | "expression" | "reaction"
>) {
  const name = useBuddyName(buddy);
  return <BuddyActor {...SCHOOL_LOOK} fit="ink" kind={buddy.kind} label={name} {...props} />;
}

/** Cheers where their work ends, whatever they got right. Nothing for one who hasn't picked theirs. */
export function BuddyCheer() {
  const buddy = useOwnStudent()?.buddy;

  return (
    buddy && (
      <OwnBuddy buddy={buddy} className="[--buddy-height:7rem]" reaction={{ act: "cheer" }} />
    )
  );
}
