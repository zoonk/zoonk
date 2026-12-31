"use client";

import { type SpeakingPaperView } from "@zoonk/core/language/exam-speaking/speaking-contract";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { ListGroup } from "../../_components/list-group";
import {
  Page,
  PageSection,
  PageSectionDetail,
  PageSectionFooter,
  PageSectionHeader,
  PageSectionTitle,
  PageTitle,
} from "../../_components/page";
import { LearnPageBar } from "../../shell/learn-bar";
import { CallsPaused } from "../conversation/calls-paused";
import { TaskRow } from "./speaking-task-row";

export function SpeakingPaperSection({
  taskHref,
  paper,
  resultHref,
  title,
}: {
  taskHref: (task: string) => string;
  paper: SpeakingPaperView;
  resultHref: (conversationId: string) => string;
  title?: string;
}) {
  const t = useExtracted();
  const titleId = useId();
  const [expanded, setExpanded] = useState<string | null>(null);
  const paused = paper.access === "callsPaused";

  return (
    <PageSection aria-labelledby={titleId} data-slot="speaking-paper">
      <PageSectionHeader>
        <PageSectionTitle id={titleId}>{title ?? t("Speaking")}</PageSectionTitle>
        {!title && <PageSectionDetail>{paper.title}</PageSectionDetail>}
      </PageSectionHeader>

      {paused && !expanded && <CallsPaused />}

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
  );
}

export function SpeakingExamScreen({
  backHref,
  paper,
  resultHref,
  taskHref,
}: {
  backHref: string;
  paper: SpeakingPaperView;
  resultHref: (conversationId: string) => string;
  taskHref: (task: string) => string;
}) {
  const t = useExtracted();

  return (
    <article className="flex min-w-0 flex-col">
      <LearnPageBar back={{ href: backHref, label: t("Speaking") }} title={t("Speaking exam")} />
      <Page>
        <PageTitle>{t("Speaking exam")}</PageTitle>
        <SpeakingPaperSection
          paper={paper}
          resultHref={resultHref}
          taskHref={taskHref}
          title={paper.title}
        />
      </Page>
    </article>
  );
}
