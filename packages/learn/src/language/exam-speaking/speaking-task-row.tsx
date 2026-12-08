"use client";

import {
  type SpeakingPaperTaskView,
  type SpeakingTaskView,
} from "@zoonk/core/language/exam-speaking/speaking-contract";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  FoldChevron,
} from "@zoonk/ui/components/collapsible";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";
import { PlayIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { useState } from "react";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
} from "../../_components/list-group";
import { SubscribeGate } from "../../_components/subscribe-gate";
import { useFormatDuration } from "../../_utils/time-format";
import { LearnLink } from "../../learn-link";
import { useCriterionGloss, useTaskActivity, useTaskRoleLabel } from "./exam-speaking-labels";

/** A range keeps its own label, since the shared duration has no range form. */
export function useTaskMinutes() {
  const t = useExtracted();
  const formatDuration = useFormatDuration();

  return ({ max, min }: SpeakingTaskView["minutes"]) =>
    min === max
      ? formatDuration(max)
      : t("{min}–{max} min", { max: String(max), min: String(min) });
}

function usePrepFact() {
  const t = useExtracted();
  const format = useFormatter();
  const formatDuration = useFormatDuration();

  return function prepFact(task: SpeakingTaskView): string | null {
    if (task.prepMinutes <= 0) {
      return null;
    }

    return task.prepShared
      ? t({
          description:
            "Time the learner gets to prepare before answering these speaking exam tasks. {tasks} lists task numbers.",
          message: "{time} to prepare tasks {tasks}",
          values: {
            tasks: format.list(task.prepShared.tasks.map(String), { type: "conjunction" }),
            time: formatDuration(Math.round(task.prepShared.minutes)),
          },
        })
      : t({
          description: "Time the learner gets to prepare before answering a speaking exam task.",
          message: "{time} to prepare",
          values: { time: formatDuration(Math.round(task.prepMinutes)) },
        });
  };
}

function useTaskFacts() {
  const roleLabel = useTaskRoleLabel();
  const minutes = useTaskMinutes();
  const prepFact = usePrepFact();

  return (task: SpeakingTaskView) =>
    [roleLabel(task.role), minutes(task.minutes), prepFact(task)]
      .filter((fact) => fact !== null)
      .join(FACT_SEPARATOR);
}

function useLastTryText() {
  const t = useExtracted();

  return (
    { atLevel, nearLevel, rated }: NonNullable<SpeakingPaperTaskView["lastTry"]>,
    level: string,
  ) => {
    if (rated === 0) {
      return t("Last try: no estimate");
    }

    if (atLevel > 0) {
      return t("Last try: at {level} on {count} of {rated} criteria", {
        count: String(atLevel),
        level,
        rated: String(rated),
      });
    }

    return nearLevel > 0
      ? t("Last try: near {level} on {count} of {rated} criteria", {
          count: String(nearLevel),
          level,
          rated: String(rated),
        })
      : t("Last try: below {level}", { level });
  };
}

export function TaskRow({
  busy,
  defaultOpen,
  index,
  language,
  level,
  needsSubscription,
  note,
  onStart,
  paused,
  resultHref,
  starting,
  task,
}: {
  busy: boolean;
  defaultOpen: boolean;
  index: number;
  language: string;
  level: string;
  /** The tasks look as they do for a subscriber; "Start" then shows the gate in its place. */
  needsSubscription: boolean;
  note?: React.ReactNode;
  onStart: () => void;
  paused: boolean;
  resultHref: (conversationId: string) => string;
  starting: boolean;
  task: SpeakingPaperTaskView;
}) {
  const t = useExtracted();
  const format = useFormatter();
  const facts = useTaskFacts();
  const gloss = useCriterionGloss();
  const activity = useTaskActivity();
  const lastTryText = useLastTryText();
  const [gated, setGated] = useState(false);
  const [open, setOpen] = useState(defaultOpen);
  const asks = activity(task);

  return (
    <Collapsible data-slot="speaking-task" onOpenChange={setOpen} open={open}>
      <CollapsibleTrigger className={LIST_ROW_INTERACTIVE_CLASS} id={getTaskRowId(task.key)}>
        <ListRowLeading>
          <ListRowIcon className="font-mono text-xs tabular-nums">{index + 1}</ListRowIcon>
        </ListRowLeading>
        <ListRowContent>
          <ListRowTitle>{asks}</ListRowTitle>
          {open && asks !== task.name && (
            <ListRowDescription lang={language}>{task.name}</ListRowDescription>
          )}
          <ListRowDescription>{facts(task)}</ListRowDescription>
          {task.lastTry && (
            <ListRowDescription>{lastTryText(task.lastTry, level)}</ListRowDescription>
          )}
        </ListRowContent>
        <FoldChevron />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="flex flex-col items-start gap-3 ps-7 pt-1 pb-4">
          <p className="text-muted-foreground max-w-column text-sm">
            {t("Rated on {criteria}.", {
              criteria: format.list(
                task.criteria.map((criterion) => gloss(criterion)),
                { type: "conjunction" },
              ),
            })}
          </p>
          {gated && <SubscribeGate title={t("Speaking practice needs a subscription")} />}
          <div className="flex flex-wrap gap-2">
            {paused && <p className="text-muted-foreground text-sm">{t("Calls are paused")}</p>}
            {!paused && !gated && (
              <Button
                busy={starting}
                disabled={busy}
                focusableWhenDisabled
                icon={<PlayIcon aria-hidden="true" />}
                onClick={needsSubscription ? () => setGated(true) : onStart}
                size="sm"
                variant="outline"
              >
                {t({
                  description: "[start-button] Button that starts a learning activity.",
                  message: "Start",
                })}
              </Button>
            )}
            {task.lastTry && (
              <LearnLink
                className={buttonVariants({ size: "sm", variant: "outline" })}
                href={resultHref(task.lastTry.conversationId)}
              >
                {t("Last result")}
              </LearnLink>
            )}
          </div>
          {note}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

export function getTaskRowId(task: string): string {
  return `speaking-task-${task}`;
}
