"use client";

import { countDoneMissions } from "@zoonk/core/sessions/missions";
import { cn } from "@zoonk/ui/lib/utils";
import { BuddyArt } from "../buddies/buddy-art";
import { MissionsRing } from "../buddies/missions-ring";
import { useTodayScreen } from "./today-context";

/** The buddy's face wearing the day's missions as a ring, as the tab bar draws it. */
export function MissionsFace({
  className,
  faceClassName,
}: {
  className?: string;
  faceClassName?: string;
}) {
  const { buddy, missions } = useTodayScreen();
  const list = missions?.missions ?? [];

  return (
    <MissionsRing
      className={cn("-mx-0.5 size-5 shrink-0", className)}
      missions={{ done: countDoneMissions(list), total: list.length }}
      moment={false}
    >
      <BuddyArt buddy={buddy} className={cn("size-4", faceClassName)} view="face" />
    </MissionsRing>
  );
}
