"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import {
  ListRowBody,
  ListRowContent,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { StatusMark } from "../_components/status-mark";
import { useLessonCount } from "../plan/use-bases-texts";
import { type PathStageView, getStageOver } from "./path-stages";

/** A stage's mark, a fold's check or the goal's flag share this column; a row with none in a list of marked rows keeps it. */
export const STAGE_MARK_CLASS = "flex w-6 shrink-0 items-center justify-center self-center";

/**
 * A stage's rows sit under its title, so their marks line up with the stage's name, and their fills
 * still reach the column as any row under another does.
 */
export const STAGE_ROWS_CLASS = "ps-(--row-indent) [--row-indent:--spacing(9)]";

/**
 * A stage with no lessons given, such as where a test starts the learner, shows no count; one with no
 * state of its own to show (a shared plan nobody has walked, or over the lesson a test starts the
 * learner on, whose row shows it) shows no mark, and its name starts on the column's edge with its
 * rows one level under it (`nested-rows`).
 */
type ListedStage = Pick<PathStageView, "number"> &
  Partial<Pick<PathStageView, "lessonsDone" | "lessonsKnown" | "lessonsTotal" | "state">>;

export function usePathStageName() {
  const t = useExtracted();

  return (number: number): string =>
    t({
      description:
        "Names one of the numbered parts of a learning plan, each about ten lessons long.",
      message: "Stage {number, number}",
      values: { number },
    });
}

/** A run of finished stages under one row: "Stages 1–3". */
export function usePathStagesName() {
  const t = useExtracted();

  return (stages: readonly Pick<PathStageView, "number">[]): string =>
    t({
      description:
        "Names a run of finished numbered parts of a learning plan, folded into one row, such as “Stages 1–3”.",
      message: "Stages {first, number}–{last, number}",
      values: { first: stages[0]?.number ?? 0, last: stages.at(-1)?.number ?? 0 },
    });
}

function useStageValue() {
  const t = useExtracted();
  const lessonCount = useLessonCount();

  return function stageValue({ lessonsDone = 0, lessonsTotal, state }: ListedStage) {
    if (lessonsTotal === undefined) {
      return null;
    }

    return state === "current"
      ? t("{done, number} of {total, number}", { done: lessonsDone, total: lessonsTotal })
      : lessonCount(lessonsTotal);
  };
}

export function useStageState() {
  const t = useExtracted();

  return (stage: ListedStage & Pick<PathStageView, "state">): string => {
    const over = getStageOver(stage);

    if (over === "known") {
      return t({
        description:
          "[stage-status] Read aloud after a stage's name in the plan: a test showed the learner already knew all its lessons.",
        id: "stageSkipped",
        message: ", skipped",
      });
    }

    if (over === "done") {
      return t(", done");
    }

    if (stage.state === "current") {
      return t(", you are here");
    }

    return (stage.lessonsDone ?? 0) > 0 ? t(", in progress") : "";
  };
}

/** The mark a lesson's row has; a stage whose lessons a test found known has a known chapter's. */
function getStageMark(stage: ListedStage & Pick<PathStageView, "state">) {
  const over = getStageOver(stage);

  if (over === "known") {
    return "skipped";
  }

  if (over === "done") {
    return "done";
  }

  return stage.state === "current" ? "next" : "todo";
}

/**
 * A stage's row: where it stands as the mark a lesson's row has (done, known, where the learner is,
 * ahead), its name, and its lessons, as "5 of 12" where the learner is.
 */
export function PathStageRowContent({ stage }: { stage: ListedStage }) {
  const name = usePathStageName()(stage.number);
  const value = useStageValue()(stage);
  const stageState = useStageState();
  const { state } = stage;
  const spoken = state ? stageState({ ...stage, state }) : "";

  return (
    <>
      {state && (
        <span className={STAGE_MARK_CLASS} data-slot="list-row-leading">
          <StatusMark status={getStageMark({ ...stage, state })} />
        </span>
      )}
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle className={cn(state === "done" && "text-muted-foreground")}>
            {name}
            {spoken && <span className="sr-only">{spoken}</span>}
          </ListRowTitle>
        </ListRowContent>
        {value && <ListRowTrailing>{value}</ListRowTrailing>}
      </ListRowBody>
    </>
  );
}
