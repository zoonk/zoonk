"use client";

import {
  type SpeakingPaperTaskView,
  type SpeakingTaskView,
} from "@zoonk/core/language/exam-speaking/speaking-contract";
import { buttonVariants } from "@zoonk/ui/components/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  FoldChevron,
} from "@zoonk/ui/components/collapsible";
import { HistoryIcon, TimerIcon, UserRoundCheckIcon, UsersRoundIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
} from "../../_components/list-group";
import { RevealWhenShown } from "../../_components/reveal-when-shown";
import { useFormatDuration } from "../../_utils/time-format";
import { LearnLink } from "../../learn-link";
import { CallsPaused } from "../conversation/calls-paused";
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

export function SpeakingRoleIcon({ task }: { task: SpeakingTaskView }) {
  const Mark = task.role === "partner" ? UsersRoundIcon : UserRoundCheckIcon;
  return <Mark aria-hidden="true" />;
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
  open,
  onOpenChange,
  language,
  level,
  href,
  paused,
  resultHref,
  task,
}: {
  open: boolean;
  onOpenChange: (value: boolean) => void;
  language: string;
  level: string;
  href: string;
  paused: boolean;
  resultHref: (conversationId: string) => string;
  task: SpeakingPaperTaskView;
}) {
  const t = useExtracted();
  const format = useFormatter();
  const roleName = useTaskRoleLabel();
  const minutes = useTaskMinutes();
  const prep = usePrepFact();
  const gloss = useCriterionGloss();
  const activity = useTaskActivity();
  const lastTryText = useLastTryText();

  const asks = activity(task);
  const preparation = prep(task);

  return (
    <Collapsible data-slot="speaking-task" onOpenChange={onOpenChange} open={open}>
      <CollapsibleTrigger className={LIST_ROW_INTERACTIVE_CLASS} id={getTaskRowId(task.key)}>
        <ListRowLeading>
          <ListRowIcon>
            <SpeakingRoleIcon task={task} />
          </ListRowIcon>
        </ListRowLeading>
        <ListRowContent>
          <ListRowTitle lang={asks === task.name ? language : undefined}>{asks}</ListRowTitle>
          <ListRowDescription>{roleName(task.role)}</ListRowDescription>
        </ListRowContent>
        <span className="text-muted-foreground self-center text-xs whitespace-nowrap tabular-nums">
          {minutes(task.minutes)}
        </span>{" "}
        <FoldChevron />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="flex flex-col items-start gap-3 ps-7 pt-1 pb-4">
          {preparation && (
            <p className="flex items-start gap-2 text-sm">
              <TimerIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              {preparation}
            </p>
          )}
          {task.lastTry && (
            <p className="flex items-start gap-2 text-sm">
              <HistoryIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              {lastTryText(task.lastTry, level)}
            </p>
          )}
          <p className="text-muted-foreground max-w-column text-sm">
            {t("Rated on {criteria}.", {
              criteria: format.list(
                task.criteria.map((criterion) => gloss(criterion)),
                { type: "conjunction" },
              ),
            })}
          </p>
          {paused && open && (
            <>
              <CallsPaused />
              <RevealWhenShown />
            </>
          )}
          {(!paused || task.lastTry) && (
            <div className="flex flex-wrap gap-2">
              {!paused && (
                <LearnLink
                  className={buttonVariants({ size: "sm", variant: "outline" })}
                  href={href}
                >
                  {t({
                    description: "[open-action] Opens what the row or card shows.",
                    message: "Open",
                  })}
                </LearnLink>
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
          )}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

export function getTaskRowId(task: string): string {
  return `speaking-task-${task}`;
}
