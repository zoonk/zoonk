"use client";

import { type PlanPathFields } from "@zoonk/core/plans/plan-path-view-contract";
import { Button } from "@zoonk/ui/components/button";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";
import { ChevronDownIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { StageList, StageListPlace, getPlaceKey } from "./stage-list";
import { NOWHERE_YET, type StageRow, listStagePlaces } from "./stage-rows";

/** A stage as a plan nobody walked yet names it. */
type PreviewStage = Pick<StageRow, "lessonsTotal" | "subject" | "title"> & {
  closer: "call" | "trickster" | null;
  isDone?: boolean;
};

const SHOWN = 6;

/** A plan's own stages, each named by its chapters. */
export function toPreviewStages(stages: PlanPathFields["stages"]): PreviewStage[] {
  return stages.map(({ chapters, end, lessonsTotal, state }) => ({
    closer: end && end.kind !== "practice" ? end.kind : null,
    isDone: state === "done",
    lessonsTotal,
    subject: chapters[0]?.subject ?? null,
    title: [...new Set(chapters.map(({ title }) => title))].filter(Boolean).join(FACT_SEPARATOR),
  }));
}

function toRow(stage: PreviewStage, number: number): StageRow {
  const isDone = stage.isDone ?? false;

  return {
    closer: stage.closer && {
      kind: stage.closer,
      planItemId: null,
      state: isDone ? "done" : "todo",
    },
    id: number,
    lastNumber: number,
    lessonsDone: isDone ? stage.lessonsTotal : 0,
    lessonsTotal: stage.lessonsTotal,
    number,
    picture: null,
    state: isDone ? "done" : "todo",
    subject: stage.subject,
    title: stage.title,
  };
}

/** Stages in a row about the same thing, with nothing closing one before the next, are one place. */
function toRows(stages: readonly PreviewStage[]): StageRow[] {
  const rows: StageRow[] = [];

  for (const [index, stage] of stages.entries()) {
    const row = toRow(stage, index + 1);
    const last = rows.at(-1);

    if (
      last &&
      last.closer === null &&
      last.state === row.state &&
      last.subject === row.subject &&
      last.title === row.title
    ) {
      rows[rows.length - 1] = { ...last, closer: row.closer, lastNumber: row.number };
    } else {
      rows.push(row);
    }
  }

  return rows;
}

/** A plan's stages for someone deciding on it: the first ones, then the rest at a press. */
export function StagesPreview({ stages }: { stages: readonly PreviewStage[] }) {
  const t = useExtracted();
  const [isWhole, setIsWhole] = useState(false);
  const rows = toRows(stages);
  const shown = isWhole ? rows : rows.slice(0, SHOWN);
  const hidden = stages.length - (shown.at(-1)?.lastNumber ?? 0);

  return (
    <div className="flex flex-col items-start gap-2">
      <StageList className="w-full">
        {listStagePlaces({ here: NOWHERE_YET, stages: shown }).map((place, index) => (
          <StageListPlace
            hrefFor={() => null}
            isFirst={index === 0}
            key={getPlaceKey(place)}
            place={place}
            showSubject
          />
        ))}
      </StageList>

      {hidden > 0 && (
        <Button edge="start" onClick={() => setIsWhole(true)} size="sm" variant="ghost">
          {t("{count, plural, one {# more stage} other {# more stages}}", { count: hidden })}
          <ChevronDownIcon aria-hidden="true" data-icon="inline-end" />
        </Button>
      )}
    </div>
  );
}
