"use client";

import { getNewMessagePath } from "@/lib/family-paths";
import { getAttendancePath, getClassKeysPath, getClassSetupPath } from "@/lib/school-paths";
import { type SeenClass } from "@zoonk/core/schools/day/see-class";
import { TaskHeaderMenu } from "@zoonk/learn/_components/task-header";
import { LearnLink } from "@zoonk/learn/learn-link";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import {
  ClipboardCheckIcon,
  KeyRoundIcon,
  MessageCircleIcon,
  SlidersHorizontalIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";

/** What a teacher does less often on a class's page, or finds on Today first. */
export function ClassMenu({ id, may }: Pick<SeenClass, "id" | "may">) {
  const t = useExtracted();

  return (
    (may.changeClass || may.seeAttendance || may.seeKeys || may.writeFamilies) && (
      <TaskHeaderMenu>
        {may.seeAttendance && (
          <DropdownMenuItem render={<LearnLink href={getAttendancePath(id)} />}>
            <ClipboardCheckIcon aria-hidden="true" />
            {t("Attendance")}
          </DropdownMenuItem>
        )}
        {may.writeFamilies && (
          <DropdownMenuItem render={<LearnLink href={getNewMessagePath({ classId: id })} />}>
            <MessageCircleIcon aria-hidden="true" />
            {t("Write to the families")}
          </DropdownMenuItem>
        )}
        {may.seeKeys && (
          <DropdownMenuItem render={<LearnLink href={getClassKeysPath(id)} />}>
            <KeyRoundIcon aria-hidden="true" />
            {t("How students log in")}
          </DropdownMenuItem>
        )}
        {may.changeClass && (
          <DropdownMenuItem render={<LearnLink href={getClassSetupPath(id)} />}>
            <SlidersHorizontalIcon aria-hidden="true" />
            {t({ description: "The page that sets up one class.", message: "Class setup" })}
          </DropdownMenuItem>
        )}
      </TaskHeaderMenu>
    )
  );
}
