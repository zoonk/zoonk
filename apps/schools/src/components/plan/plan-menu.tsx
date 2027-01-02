"use client";

import { TaskHeaderMenu } from "@zoonk/learn/_components/task-header";
import { ReportProblemItem } from "@zoonk/learn/feedback/report-problem-item";
import { LearnLink } from "@zoonk/learn/learn-link";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { SendIcon } from "@zoonk/ui/components/send-icon";
import { CopyIcon, PlayIcon, Trash2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ContentReports } from "../library/content-reports";
import { type PlanView, isToSend } from "./plan-parts";
import { type PlanActions } from "./use-plan-actions";

/** What a teacher does less often with a plan. */
export function PlanMenu({
  actions,
  teachPath,
  view: { page, seen },
}: {
  actions: PlanActions;
  /** Gives the class, or goes through it before its day. Left out while that's the page's own button. */
  teachPath?: string;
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
        {teachPath && (
          <DropdownMenuItem render={<LearnLink href={teachPath} />}>
            <PlayIcon aria-hidden="true" />
            {t({
              description: "[button] A teacher starts giving a class.",
              message: "Start class",
            })}
          </DropdownMenuItem>
        )}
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
