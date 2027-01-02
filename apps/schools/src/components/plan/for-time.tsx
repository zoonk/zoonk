"use client";

import { useExtracted } from "next-intl";
import { useTimeName } from "./pick-time";

type Time = { day: string; starts: string | null };

/** "For Friday at 9:00", under what a class would have then. */
export function useForTime(today: string) {
  const t = useExtracted();
  const nameTime = useTimeName(today);

  return (time: Time) =>
    t({
      description:
        "[class-time] When a class would have a topic. {when} is a day and time: Friday at 9:00.",
      message: "For {when}",
      values: { when: nameTime(time) },
    });
}

export function ForTime({ time, today }: { time: Time; today: string }) {
  return useForTime(today)(time);
}
