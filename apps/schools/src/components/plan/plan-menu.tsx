"use client";

import { TaskHeaderMenu } from "@zoonk/learn/_components/task-header";
import { ReportProblemItem } from "@zoonk/learn/feedback/report-problem-item";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { CalendarDaysIcon, Trash2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ContentReports } from "../library/content-reports";
import { type PlanView, isToCreate } from "./plan-parts";

/** What a teacher does less often with a plan. */
export function PlanMenu({
  onPick,
  onRemove,
  view: { draft, page, schoolClass, seen },
}: {
  onPick: () => void;
  onRemove: () => void;
  view: PlanView;
}) {
  const t = useExtracted();
  const mayRemove = Boolean(seen?.may.change);

  const canMove =
    // A class with no day yet asks for one where it's saved.
    (Boolean(draft?.time) || mayRemove) &&
    schoolClass.times.length > 1 &&
    // Its day is beside the button that creates it.
    !isToCreate({ draft, page });

  const mayReport = page.item.isShared && page.content !== null;

  if (!canMove && !mayRemove && !mayReport) {
    return null;
  }

  return (
    <ContentReports classSubjectId={schoolClass.classSubjectId} itemId={page.item.id}>
      <TaskHeaderMenu>
        {canMove && (
          <DropdownMenuItem onClick={onPick}>
            <CalendarDaysIcon aria-hidden="true" />
            {t("Another time")}
          </DropdownMenuItem>
        )}
        {mayRemove && (
          <DropdownMenuItem onClick={onRemove}>
            <Trash2Icon aria-hidden="true" />
            {t("Take it off the calendar")}
          </DropdownMenuItem>
        )}
        {mayReport && <ReportProblemItem screen="plan" />}
      </TaskHeaderMenu>
    </ContentReports>
  );
}
