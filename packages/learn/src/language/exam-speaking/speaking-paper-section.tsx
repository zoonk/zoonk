"use client";

import { type SpeakingPaperView } from "@zoonk/core/language/exam-speaking/speaking-contract";
import { useExtracted } from "next-intl";
import { useId } from "react";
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
  title,
}: {
  taskHref: (task: string) => string;
  paper: SpeakingPaperView;
  title?: string;
}) {
  const t = useExtracted();
  const titleId = useId();

  return (
    <PageSection aria-labelledby={titleId} data-slot="speaking-paper">
      <PageSectionHeader>
        <PageSectionTitle id={titleId}>{title ?? t("Speaking exam")}</PageSectionTitle>
        {!title && <PageSectionDetail>{paper.title}</PageSectionDetail>}
      </PageSectionHeader>

      {paper.access === "callsPaused" && <CallsPaused />}

      <ListGroup>
        <ol>
          {paper.tasks.map((task, index) => (
            <li key={task.key}>
              <TaskRow
                href={taskHref(task.key)}
                language={paper.language}
                number={index + 1}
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
  taskHref,
}: {
  backHref: string;
  paper: SpeakingPaperView;
  taskHref: (task: string) => string;
}) {
  const t = useExtracted();

  return (
    <article className="flex min-w-0 flex-col">
      <LearnPageBar back={{ href: backHref, label: t("Speaking") }} title={t("Speaking exam")} />
      <Page>
        <PageTitle>{t("Speaking exam")}</PageTitle>
        <SpeakingPaperSection paper={paper} taskHref={taskHref} title={paper.title} />
      </Page>
    </article>
  );
}
