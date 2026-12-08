"use client";

import { useExtracted } from "next-intl";
import {
  CURRENT_ROW_CLASS,
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "../../_components/list-group";
import { useFormatDuration } from "../../_utils/time-format";
import { BlockMark } from "../../session/block-mark";
import { type DayStep } from "../../session/session-types";
import { useBlockTitle } from "../../session/use-block-copy";

/**
 * What starts now, at the head of the plan: the day's next step with its minutes, held like Today's
 * next row. Tapping it does what the screen's main action does.
 */
export function RevealFirstStep({
  first,
  onStart,
  pending,
  step,
}: {
  /** Nothing is done yet: a lesson is the plan's first. */
  first: boolean;
  onStart: () => void;
  pending: boolean;
  step: DayStep;
}) {
  const t = useExtracted();
  const blockTitle = useBlockTitle();
  const formatDuration = useFormatDuration();

  return (
    <ListGroup>
      <ListRowButton
        aria-busy={pending}
        className={CURRENT_ROW_CLASS}
        disabled={pending}
        onClick={onStart}
      >
        <ListRowLeading>
          <BlockMark block={step} />
        </ListRowLeading>
        <ListRowContent>
          <ListRowTitle>{blockTitle(step)}</ListRowTitle>
          {first && step.kind === "learn" && (
            <ListRowDescription>{t("Lesson 1")}</ListRowDescription>
          )}
        </ListRowContent>
        <ListRowTrailing className="font-mono text-xs tabular-nums">
          {formatDuration(step.estimatedMinutes)}
        </ListRowTrailing>
      </ListRowButton>
    </ListGroup>
  );
}
