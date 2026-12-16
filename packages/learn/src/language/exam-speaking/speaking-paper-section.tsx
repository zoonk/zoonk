"use client";

import { type SpeakingPaperView } from "@zoonk/core/language/exam-speaking/speaking-contract";
import { useExtracted } from "next-intl";
import { useEffect, useId, useState } from "react";
import { ListGroup } from "../../_components/list-group";
import {
  PageSection,
  PageSectionDetail,
  PageSectionFooter,
  PageSectionHeader,
  PageSectionTitle,
} from "../../_components/page";
import { CallsPaused } from "../conversation/calls-paused";
import { TaskRow, getTaskRowId } from "./speaking-task-row";

function useOpenTask(openTask: string | null) {
  useEffect(() => {
    if (!openTask) {
      return;
    }

    const row = document.querySelector<HTMLElement>(`#${CSS.escape(getTaskRowId(openTask))}`);
    row?.scrollIntoView({ block: "center" });
    row?.focus({ preventScroll: true });
  }, [openTask]);
}

export function SpeakingPaperSection({
  taskHref,
  children,
  pausedAtHub = false,
  openTask = null,
  paper,
  resultHref,
  title,
}: {
  taskHref: (task: string) => string;
  children?: React.ReactNode;
  pausedAtHub?: boolean;
  openTask?: string | null;
  paper: SpeakingPaperView;
  resultHref: (conversationId: string) => string;
  title?: string;
}) {
  const t = useExtracted();
  const titleId = useId();
  const [expanded, setExpanded] = useState(openTask);
  const paused = pausedAtHub || paper.access === "callsPaused";
  const showPause = paused && !paper.tasks.some((task) => task.key === expanded);

  useOpenTask(openTask);

  return (
    <>
      {children && showPause && <CallsPaused />}
      {children}
      <PageSection aria-labelledby={titleId} data-slot="speaking-paper">
        <PageSectionHeader>
          <PageSectionTitle id={titleId}>{title ?? t("Speaking")}</PageSectionTitle>
          <PageSectionDetail>{paper.title}</PageSectionDetail>
        </PageSectionHeader>

        {!children && showPause && <CallsPaused />}

        <ListGroup>
          <ol>
            {paper.tasks.map((task) => (
              <li key={task.key}>
                <TaskRow
                  open={expanded === task.key}
                  onOpenChange={(value) => setExpanded(value ? task.key : null)}
                  language={paper.language}
                  level={paper.level}
                  href={taskHref(task.key)}
                  paused={paused}
                  resultHref={resultHref}
                  task={task}
                />
              </li>
            ))}
          </ol>
        </ListGroup>

        <PageSectionFooter>
          <a className="hit-area relative" href={paper.source} rel="noreferrer" target="_blank">
            {t("Official format")}
          </a>
        </PageSectionFooter>
      </PageSection>
    </>
  );
}
