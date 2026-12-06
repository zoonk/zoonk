"use client";

import { type CheckpointChallenge } from "@zoonk/core/language/conversations/checkpoint-call-contract";
import {
  GenerationTimelineDescription,
  GenerationTimelineTitle,
} from "@zoonk/ui/components/generation-timeline";
import { useExtracted } from "next-intl";
import { TaskActions } from "../../_components/task-layout";
import { WritingWait } from "../../generation/writing-wait";
import { TaskStudyBlockSkipMenu } from "../../session/study-block-skip-menu";
import { TaskFrame, TaskMainButton } from "../../shell/task-frame";
import { CallStartNote } from "./call-limit-message";
import { useConversationTitle } from "./conversation-labels";
import { type CallStartOutcome, useCallStart } from "./use-call-start";

export function CheckpointCallPreparing({
  challenge,
  exitHref,
  onStart,
  unitTitle,
}: {
  challenge: CheckpointChallenge;
  exitHref: string;
  onStart: () => Promise<CallStartOutcome>;
  unitTitle: string;
}) {
  const t = useExtracted();

  const title = useConversationTitle({ challenge, exam: null, examTask: null, kind: "checkpoint" });

  const call = useCallStart({ onStart });

  if (call.writing) {
    return (
      <TaskFrame exitHref={exitHref} headerEnd={<TaskStudyBlockSkipMenu />} headerTitle={title}>
        <WritingWait kind="conversationCall" writing={call.writing}>
          <GenerationTimelineTitle>{t("Getting your call ready")}</GenerationTimelineTitle>
          <GenerationTimelineDescription>
            {t("This takes about half a minute.")}
          </GenerationTimelineDescription>
        </WritingWait>
      </TaskFrame>
    );
  }

  return (
    <TaskFrame
      exitHref={exitHref}
      footer={
        <TaskActions>
          <TaskMainButton busy={call.isStarting} onClick={call.start}>
            {t({
              description: "[start-button] Button that starts a learning activity.",
              message: "Start",
            })}
          </TaskMainButton>
        </TaskActions>
      }
      headerEnd={<TaskStudyBlockSkipMenu disabled={call.isStarting} />}
      headerTitle={title}
    >
      <header className="flex flex-col gap-2">
        <h1 className="text-title text-balance">{unitTitle}</h1>
        <p className="text-muted-foreground">
          {t("A short voice call with an AI character, about this unit.")}
        </p>
        <CallStartNote call={call} failed={t("The call didn't start. Try again in a moment.")} />
      </header>
    </TaskFrame>
  );
}
