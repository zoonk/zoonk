"use client";

import { pickToday } from "@/lib/school-clock";
import { findTaken, usePhoneRolls } from "@/offline/use-phone-rolls";
import { isSameRoll } from "@/offline/waiting-rolls";
import { type Today, type TodayMeeting } from "@zoonk/core/schools/day/list-today";
import { type ComingLesson } from "@zoonk/core/schools/teaching/get-plan-list";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { type NextClass, getMeetingKey, pickNext, pickNow } from "./pick-now";

/** Today's classes with what this phone took since the page was read, sent or not, and how the clock sorts them. */
export function useOwnDay({
  coming,
  now,
  today,
}: {
  coming: readonly ComingLesson[];
  now: number;
  today: Pick<Today, "meetings" | "schools">;
}) {
  const rolls = usePhoneRolls();
  const [said, setSaid] = useState<readonly string[]>([]);
  const [addingTo, setAddingTo] = useState<string | null>(null);

  const meetings = pickToday({ from: today.meetings, now, schools: today.schools }).map(
    (meeting): TodayMeeting => {
      const { classId, day, roll } = meeting;
      const isSaid = said.includes(getMeetingKey(meeting));
      const own = isSaid ? { ...meeting, state: "taught" as const } : meeting;

      if (!roll) {
        return own;
      }

      const taken = findTaken(rolls, { classId, day, slot: roll.slot });
      return taken ? { ...own, roll: { ...roll, taken } } : own;
    },
  );

  const unsent = rolls.waiting.filter(({ tried }) => tried);
  const day = pickNow({ meetings, now });

  // A note or a photo not sent yet stays in front of them, even once the class it's about is over.
  const held = meetings.find((meeting) => getMeetingKey(meeting) === addingTo);

  const next: NextClass | null = held
    ? { is: "class", isOwed: false, meeting: held }
    : pickNext({ coming, day, meetings, now, schools: today.schools });

  const router = useRouter();
  const refreshed = useRef<string | null>(null);

  const exhausted = next
    ? ""
    : coming
        .flatMap(({ classSubjectId, time }) =>
          time ? [`${classSubjectId}:${time.day}:${time.slot}`] : [],
        )
        .join(",");

  useEffect(() => {
    if (exhausted && refreshed.current !== exhausted) {
      refreshed.current = exhausted;
      router.refresh();
    }
  }, [exhausted, router]);

  return {
    /** The school's crest, for whoever works at more than one. */
    crestOf: ({ schoolId }: { schoolId: string }) =>
      today.schools.length > 1 ? (today.schools.find(({ id }) => id === schoolId) ?? null) : null,
    day,
    /** What day it is at a school, by its own clock. */
    dayAt: (schoolId: string) =>
      getIsoDay({
        now: new Date(now),
        timeZone: today.schools.find(({ id }) => id === schoolId)?.timeZone ?? "UTC",
      }),
    /** What the class would do then. One that stands for all of a class's subjects takes the first with something. */
    findComing: ({ classId, classSubjectId, day: on, sessionSlot }: TodayMeeting) =>
      (classSubjectId === null
        ? coming.find((one) => one.classId === classId && one.time?.day === on && one.lesson)
        : coming.find(
            ({ classSubjectId: id, time }) =>
              id === classSubjectId && time?.day === on && time.slot === sessionSlot,
          )) ?? null,
    isAdding: held !== undefined,
    isUnsent: ({ classId, day: on, roll }: TodayMeeting) =>
      roll !== null &&
      unsent.some(({ input }) => isSameRoll(input, { classId, day: on, slot: roll.slot })),
    meetings,
    next,
    onAdding: (meeting: TodayMeeting, isAdding: boolean) =>
      setAddingTo(isAdding ? getMeetingKey(meeting) : null),
    onSaid: (meeting: TodayMeeting) => {
      setSaid((earlier) => [...earlier, getMeetingKey(meeting)]);
      setAddingTo(null);
    },
    unsent: unsent.length,
  };
}
