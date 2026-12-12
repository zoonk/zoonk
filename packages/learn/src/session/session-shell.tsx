"use client";

import { useExtracted } from "next-intl";
import { TaskClose } from "../_components/task-close";
import {
  TaskHeader,
  TaskHeaderBar,
  TaskHeaderSide,
  TaskHeaderTitle,
} from "../_components/task-header";
import { TASK_HEADER_MIDDLE_CLASS, TaskBody } from "../_components/task-layout";
import { SessionFrame } from "./session-frame";

/** The session's frame while what's next loads: what it holds depends on the learner's set. */
export function SessionShell({ exitHref }: { exitHref: string }) {
  const t = useExtracted();

  return (
    <SessionFrame aside={{ children: null, label: t("Up next") }}>
      <TaskHeader className="bg-background sticky top-0" data-slot="session-header">
        <TaskHeaderBar>
          <TaskHeaderSide align="start">
            <TaskClose href={exitHref} />
          </TaskHeaderSide>
          <div className={TASK_HEADER_MIDDLE_CLASS}>
            <TaskHeaderTitle title={t("Today")} />
          </div>
          <TaskHeaderSide align="end" />
        </TaskHeaderBar>
      </TaskHeader>
      <TaskBody />
    </SessionFrame>
  );
}
