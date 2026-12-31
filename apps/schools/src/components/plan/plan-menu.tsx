"use client";

import { TaskHeaderMenu } from "@zoonk/learn/_components/task-header";
import { ReportProblemItem } from "@zoonk/learn/feedback/report-problem-item";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { SendIcon } from "@zoonk/ui/components/send-icon";
import { CopyIcon, Trash2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ContentReports } from "../library/content-reports";
import { type PlanView, isToSend } from "./plan-parts";
import { type PlanActions } from "./use-plan-actions";

/** What a teacher does less often with a plan. */
export function PlanMenu({
  actions,
  view: { page, seen },
}: {
  actions: PlanActions;
  view: Pick<PlanView, "page" | "seen">;
}) {
  const t = useExtracted();
  const { item, own } = page;
  const isFirstTime = isToSend(seen) && seen.review === null;
  const mayReport = item.isShared && page.content !== null;

  if (!seen.may.change && !mayReport) {
    return null;
  }

  return (
    <ContentReports classSubjectId={seen.class.classSubjectId} itemId={item.id}>
      <TaskHeaderMenu>
        {isFirstTime && (
          <DropdownMenuItem onClick={actions.send}>
            <SendIcon aria-hidden="true" />
            {t({
              description: "[button] Sends a plan to whoever reads them before class.",
              message: "Send it to be read",
            })}
          </DropdownMenuItem>
        )}
        {own && (
          <DropdownMenuItem onClick={actions.useOwn}>
            <CopyIcon aria-hidden="true" />
            {t({
              description:
                "[button] A teacher changed this class before for another one. {name} is that class, such as 6A.",
              message: "Use yours from {name}",
              values: { name: own.className },
            })}
          </DropdownMenuItem>
        )}
        {seen.may.change && (
          <DropdownMenuItem onClick={actions.remove}>
            <Trash2Icon aria-hidden="true" />
            {t("Take it off the calendar")}
          </DropdownMenuItem>
        )}
        {mayReport && <ReportProblemItem screen="plan" />}
      </TaskHeaderMenu>
    </ContentReports>
  );
}
