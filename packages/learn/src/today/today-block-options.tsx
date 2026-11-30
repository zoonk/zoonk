"use client";

import { useExtracted } from "next-intl";
import { MockSchedule } from "../mock/mock-schedule";
import { type DayStep } from "../session/session-types";
import { NamedStudyBlockSkipMenu } from "../session/study-block-skip-menu";
import { useBlockTitle } from "../session/use-block-copy";
import { useTodayScreen } from "./today-context";

export function TodayBlockOptions({
  block,
  onSkipChange,
}: {
  block: DayStep;
  onSkipChange?: (block: DayStep) => void;
}) {
  const t = useExtracted();
  const title = useBlockTitle();
  const { actions } = useTodayScreen();
  const label = t("More options for {title}", { title: title(block) });
  const schedule = block.checkpoint?.mock && block.status === "pending" && block.planItemId;
  const setSkipped = actions.setBlockSkipped;

  if (schedule) {
    return <MockSchedule menuLabel={label} planItemId={schedule} />;
  }

  return (
    <NamedStudyBlockSkipMenu
      block={block}
      onSelect={
        setSkipped &&
        ((step) => {
          onSkipChange?.(step);
          return setSkipped(step);
        })
      }
      row
    />
  );
}
