"use client";

import { type SpeakingTaskView } from "@zoonk/core/language/exam-speaking/speaking-contract";
import { UserRoundCheckIcon, UsersRoundIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import {
  ListRowContent,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "../../_components/list-group";
import { useFormatDuration } from "../../_utils/time-format";
import { useTaskActivity } from "./exam-speaking-labels";

/** A range keeps its own label, since the shared duration has no range form. */
export function useTaskMinutes() {
  const t = useExtracted();
  const formatDuration = useFormatDuration();

  return ({ max, min }: SpeakingTaskView["minutes"]) =>
    min === max
      ? formatDuration(max)
      : t("{min}–{max} min", { max: String(max), min: String(min) });
}

export function SpeakingRoleIcon({ task }: { task: SpeakingTaskView }) {
  const Mark = task.role === "partner" ? UsersRoundIcon : UserRoundCheckIcon;
  return <Mark aria-hidden="true" />;
}

export function TaskRow({
  href,
  language,
  number,
  task,
}: {
  href: string;
  language: string;
  number: number;
  task: SpeakingTaskView;
}) {
  const minutes = useTaskMinutes();
  const asks = useTaskActivity()(task);

  return (
    <ListRowLink href={href}>
      <ListRowLeading className="text-muted-foreground text-sm tabular-nums">
        {number}
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle lang={asks === task.name ? language : undefined}>{asks}</ListRowTitle>
      </ListRowContent>
      <ListRowTrailing>{minutes(task.minutes)}</ListRowTrailing>
    </ListRowLink>
  );
}
