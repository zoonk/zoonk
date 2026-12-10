"use client";

import {
  GenerationTimelineDescription,
  GenerationTimelineTitle,
} from "@zoonk/ui/components/generation-timeline";
import { useExtracted } from "next-intl";
import {
  type HelpLimit,
  HelpLimitWords,
  LimitMainAction,
  useLiveLimit,
} from "../_components/help-limit-notice";
import { StatusRegion } from "../_components/status-region";
import { StepCard, StepDetail, StepHeader } from "../_components/step-card";
import { TaskHeaderTitle } from "../_components/task-header";
import { TaskActions } from "../_components/task-layout";
import { type GenerationRun } from "../generation/generation-run";
import { GenerationWait } from "../generation/generation-wait";
import { TaskFrame, TaskMainButton } from "../shell/task-frame";

function TestOutCard({ title }: { title: string }) {
  const t = useExtracted();

  return (
    <StepCard>
      <StepHeader>
        <h2 className="text-title">{t("Already know this?")}</h2>
        <StepDetail>
          {t("A few questions on {topic}. Do well, and your plan skips what you already know.", {
            topic: title,
          })}
        </StepDetail>
      </StepHeader>
    </StepCard>
  );
}

function TestOutStart({
  limit: refusal,
  onStart,
  starting,
}: {
  limit: HelpLimit | null;
  onStart: () => void;
  starting: boolean;
}) {
  const t = useExtracted();
  const limit = useLiveLimit(refusal);

  return (
    <>
      <StatusRegion>{limit && <HelpLimitWords limit={limit} />}</StatusRegion>

      {limit ? (
        <LimitMainAction limit={limit} />
      ) : (
        <TaskActions>
          <TaskMainButton busy={starting} onClick={onStart}>
            {t("Start the test")}
          </TaskMainButton>
        </TaskActions>
      )}
    </>
  );
}

export function TestOutPreparing({
  closeHref,
  limit,
  onStart,
  run,
  starting,
  title,
}: {
  closeHref: string;
  limit: HelpLimit | null;
  onStart: () => void;
  run: GenerationRun | null;
  starting: boolean;
  /** What the test covers: a chapter's name, or a language and its level. */
  title: string;
}) {
  const t = useExtracted();

  return (
    <TaskFrame
      exitHref={closeHref}
      footer={!run && <TestOutStart limit={limit} onStart={onStart} starting={starting} />}
      headerTitle={<TaskHeaderTitle title={t("Test: {chapter}", { chapter: title })} />}
    >
      {run ? (
        <GenerationWait kind="testOutQuestions" run={run}>
          <GenerationTimelineTitle>{t("Getting your test ready")}</GenerationTimelineTitle>
          <GenerationTimelineDescription>
            {t("We're writing a few questions for your test. It opens here when they're ready.")}
          </GenerationTimelineDescription>
        </GenerationWait>
      ) : (
        <TestOutCard title={title} />
      )}
    </TaskFrame>
  );
}
