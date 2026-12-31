"use client";

import { useExtracted } from "next-intl";
import { TaskClose } from "../_components/task-close";
import {
  TaskHeader,
  TaskHeaderBar,
  TaskHeaderSide,
  TaskHeaderTitle,
} from "../_components/task-header";
import { TaskHeaderMiddle } from "../_components/task-layout";
import { usePageNames } from "../shell/use-page-names";
import { SessionFrame } from "./session-frame";

/** The session's frame while what's next loads: what it holds depends on what comes next in the goal. */
export function SessionShell({
  children,
  exitHref,
}: {
  children: React.ReactNode;
  exitHref: string;
}) {
  const t = useExtracted();
  const { learn } = usePageNames();

  return (
    <SessionFrame aside={{ children: null, label: t("Up next") }}>
      <TaskHeader className="bg-background sticky top-0" data-slot="session-header">
        <TaskHeaderBar>
          <TaskHeaderSide align="start">
            <TaskClose href={exitHref} />
          </TaskHeaderSide>
          <TaskHeaderMiddle>
            <TaskHeaderTitle title={learn} />
          </TaskHeaderMiddle>
          <TaskHeaderSide align="end" />
        </TaskHeaderBar>
      </TaskHeader>
      {children}
    </SessionFrame>
  );
}
