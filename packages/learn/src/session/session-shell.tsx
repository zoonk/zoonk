"use client";

import { Skeleton } from "@zoonk/ui/components/skeleton";
import { useExtracted } from "next-intl";
import { TaskClose } from "../_components/task-close";
import {
  TaskHeader,
  TaskHeaderBar,
  TaskHeaderSide,
  TaskHeaderTitle,
} from "../_components/task-header";
import { TaskBody, TaskHeaderMiddle } from "../_components/task-layout";
import { SessionFrame } from "./session-frame";

/** The session's frame while what's next loads: what it holds depends on what comes next in the goal. */
export function SessionShell({
  children,
  exitHref,
}: {
  children?: React.ReactNode;
  exitHref: string;
}) {
  const t = useExtracted();

  return (
    <SessionFrame aside={{ children: null, label: t("Up next") }}>
      <TaskHeader className="bg-background sticky top-0" data-slot="session-header">
        <TaskHeaderBar>
          <TaskHeaderSide align="start">
            <TaskClose href={exitHref} />
          </TaskHeaderSide>
          <TaskHeaderMiddle>
            <TaskHeaderTitle title={t("Today")} />
          </TaskHeaderMiddle>
          <TaskHeaderSide align="end" />
        </TaskHeaderBar>
      </TaskHeader>
      {children ?? (
        <TaskBody aria-busy="true">
          <Skeleton className="h-7 w-3/4" />
          <Skeleton className="h-5 w-full" />
        </TaskBody>
      )}
    </SessionFrame>
  );
}
