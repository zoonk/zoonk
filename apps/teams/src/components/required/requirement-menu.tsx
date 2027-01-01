"use client";

import { useTakeOff } from "@/components/courses/take-off";
import { useGive } from "@/components/give/give";
import { useOpenByAddress } from "@/components/give/use-open-by-address";
import { MoreMenu } from "@/components/more-menu";
import { getRequiredPath } from "@/lib/required-paths";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { ArchiveIcon, BellIcon, CalendarClockIcon, PencilIcon, UserPlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useChangeCourse } from "./change-course";
import { type Schedule, useSchedule } from "./law-schedule";
import { type AskedReminder, useReminder } from "./reminder";

type Menu = {
  company: string;
  course: Parameters<typeof useTakeOff>[0]["course"] & { isOwnCourse: boolean };
  /** Whether its lessons are there to open and change. */
  hasLessons: boolean;
  give?: Parameters<typeof useGive>[0]["from"];
  /** The one of its law's schedules they go by, once they said it. */
  picked: string | null;
  /** In the page's bar instead, once nothing stands over its people. */
  hasReminder: boolean;
  reminder: AskedReminder;
  /** A team's lead has the reminder alone. */
  runs: boolean;
  schedules: readonly Schedule[];
  today: Date;
};

export function RequirementMenu({
  company,
  course,
  give: from,
  hasLessons,
  hasReminder,
  picked,
  reminder,
  runs,
  schedules,
  today,
}: Menu) {
  const t = useExtracted();
  const { id: trainingId, isOwnCourse } = course;
  const give = useGive({ company, from: from ?? {}, today });
  useOpenByAddress(give.openOn, from !== undefined);
  const takeOff = useTakeOff({ back: getRequiredPath(company), company, course });
  const change = useChangeCourse({ company, isOwnCourse, trainingId });
  const remind = useReminder(reminder);
  const schedule = useSchedule({ company, picked, schedules, trainingId });

  return (
    <>
      <MoreMenu>
        {hasReminder && (
          <DropdownMenuItem onClick={remind.press}>
            <BellIcon aria-hidden="true" />
            {remind.label}
          </DropdownMenuItem>
        )}
        {from && (
          <DropdownMenuItem onClick={give.press}>
            <UserPlusIcon aria-hidden="true" />
            {t({
              description: "Gives a course to people or teams at work. The next step asks who.",
              message: "Give it to…",
            })}
          </DropdownMenuItem>
        )}
        {hasLessons && (
          <DropdownMenuItem onClick={change.press}>
            <PencilIcon aria-hidden="true" />
            {change.label}
          </DropdownMenuItem>
        )}
        {schedule.label && (
          <DropdownMenuItem onClick={schedule.press}>
            <CalendarClockIcon aria-hidden="true" />
            {schedule.label}
          </DropdownMenuItem>
        )}
        {runs && (
          <DropdownMenuItem onClick={takeOff.press}>
            <ArchiveIcon aria-hidden="true" />
            {takeOff.label}
          </DropdownMenuItem>
        )}
      </MoreMenu>
      {remind.sheet}
      {takeOff.sheet}
      {change.sheet}
      {schedule.sheet}
    </>
  );
}
