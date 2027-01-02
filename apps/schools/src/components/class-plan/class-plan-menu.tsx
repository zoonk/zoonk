"use client";

import { getClassDaysPath } from "@/lib/library-paths";
import { type PlanSubject } from "@/lib/school-paths";
import { TaskHeaderMenu } from "@zoonk/learn/_components/task-header";
import { LearnLink } from "@zoonk/learn/learn-link";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { HistoryIcon } from "lucide-react";
import { useExtracted } from "next-intl";

export function ClassPlanMenu({ classId, ...at }: PlanSubject & { classId: string }) {
  const t = useExtracted();

  return (
    <TaskHeaderMenu>
      <DropdownMenuItem render={<LearnLink href={getClassDaysPath(classId, at)} />}>
        <HistoryIcon aria-hidden="true" />
        {t({ description: "Everything a class had so far, day by day.", message: "Days so far" })}
      </DropdownMenuItem>
    </TaskHeaderMenu>
  );
}
