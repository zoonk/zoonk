"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import {
  ListRowBody,
  ListRowContent,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { NumberTile } from "../_components/number-tile";
import { useLessonCount } from "../plan/use-bases-texts";
import { type PathStageView } from "./path-stages";

/**
 * The stage's tile, a check or the goal's flag share this column, as wide as the tile; a tile of
 * three digits grows into the gap after it, never past the column's start.
 */
export const STAGE_MARK_CLASS = "flex w-6 shrink-0 items-center justify-center self-center";

/**
 * A stage's rows sit under its title, so their marks line up with the stage's name, and their fills
 * still reach the column as any row under another does.
 */
export const STAGE_ROWS_CLASS = "ps-(--row-indent) [--row-indent:--spacing(9)]";

/** A stage with no lessons given, such as where a test starts the learner, shows no count. */
type ListedStage = Pick<PathStageView, "number" | "state"> &
  Partial<Pick<PathStageView, "lessonsDone" | "lessonsTotal">>;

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

/** A run of finished stages under one row: "Stages 1–3", or one stage's name. */
export function usePathStagesName() {
  const t = useExtracted();
  const stageName = usePathStageName();

  return (stages: readonly Pick<PathStageView, "number">[]): string => {
    const first = stages[0]?.number ?? 0;
    const last = stages.at(-1)?.number ?? first;

    return first === last
      ? stageName(first)
      : t({
          description:
            "Names a run of finished numbered parts of a learning plan, folded into one row, such as “Stages 1–3”.",
          message: "Stages {first, number}–{last, number}",
          values: { first, last },
        });
  };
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

function useStageState() {
  const t = useExtracted();

  return ({ lessonsDone = 0, state }: ListedStage): string => {
    if (state === "current") {
      return t(", you are here");
    }

    if (state === "done") {
      return t(", done");
    }

    return lessonsDone > 0 ? t(", in progress") : "";
  };
}

/** A stage's row: its number's tile, its name, and its lessons, as "5 of 12" where the learner is. */
export function PathStageRowContent({ stage }: { stage: ListedStage }) {
  const name = usePathStageName()(stage.number);
  const value = useStageValue()(stage);
  const state = useStageState()(stage);
  const current = stage.state === "current";

  return (
    <>
      <span className={cn(STAGE_MARK_CLASS, "justify-start")} data-slot="list-row-leading">
        <NumberTile current={current} value={stage.number} />
      </span>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle className={cn(stage.state === "done" && "text-muted-foreground")}>
            {name}
            {state && <span className="sr-only">{state}</span>}
          </ListRowTitle>
        </ListRowContent>
        {value && <ListRowTrailing>{value}</ListRowTrailing>}
      </ListRowBody>
    </>
  );
}
