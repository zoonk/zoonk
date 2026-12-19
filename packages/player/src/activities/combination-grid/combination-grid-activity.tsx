"use client";

import { type ActivityAnswer } from "@zoonk/core/library/activities/activity-answer-schema";
import { getActivityTemplate } from "@zoonk/core/library/activities/activity-templates";
import { cellMatches, isFillable } from "@zoonk/core/library/activities/templates/combination-grid";
import { useExtracted } from "next-intl";
import { z } from "zod";
import { ActivityCanvas, ActivityTextAlternative } from "../_components/activity-canvas";
import { useCanvasQuestion } from "../_utils/canvas-question";
import { usePracticeState } from "../_utils/use-practice-state";
import { type ActivityRendererProps } from "../activity-renderer";
import { GridBoard } from "./grid-board";
import { GridCaption, type GridCaptionSays } from "./grid-caption";
import {
  type GridFields,
  type GridFill,
  cellOptions,
  completeFill,
  fillShare,
  gridCells,
  nextEmptyCell,
} from "./grid-model";
import { GridPalette } from "./grid-palette";

const fillSchema = z.array(z.string().nullable());
const activeCellSchema = z.int().nonnegative().nullable();

type CombinationGridProps = ActivityRendererProps<"combinationGrid">;
type Content = CombinationGridProps["content"];

function checkOutput({ check, fields }: Content): string | null {
  const fallback = fields.rule === "alleles" ? "recessive" : null;

  return check.kind === "interaction" || check.kind === "explore"
    ? fallback
    : (check.output ?? fallback);
}

function expectedCells(content: Content): string[] {
  const expected = getActivityTemplate(content.template)?.computeExpected(content.fields);
  return expected?.kind === "grid" ? expected.cells : [];
}

function answerFor({ content, fill }: { content: Content; fill: GridFill }): ActivityAnswer | null {
  const output = checkOutput(content);

  if (content.check.kind === "numeric") {
    const share = output === null ? null : fillShare(fill, output);
    return share === null ? null : { kind: "numeric", value: share };
  }

  const complete = completeFill(fill);

  return content.check.kind === "interaction" && complete
    ? { cells: complete, kind: "grid" }
    : null;
}

function countedCells({
  content,
  output,
  right,
}: {
  content: Content;
  output: string | null;
  right: readonly string[];
}): ReadonlySet<number> {
  if (content.check.kind === "interaction" || output === null) {
    return new Set();
  }

  return new Set(right.flatMap((cell, index) => (cellMatches(cell, output) ? [index] : [])));
}

/** A grid being filled always says how far it's come; a grid read, not filled, says what its check counted once checked. */
function showsCaption({
  counts,
  fields,
  isChecked,
  phase,
}: {
  counts: number;
  fields: GridFields;
  isChecked: boolean;
  phase: CombinationGridProps["phase"];
}): boolean {
  if (isFillable(fields) && phase !== "explore") {
    return true;
  }

  if (phase === "explore") {
    return fields.rule === "alleles";
  }

  return isChecked && counts > 0;
}

function initialFill(answer: CombinationGridProps["answer"], size: number): GridFill {
  return answer?.kind === "grid" && answer.cells.length === size
    ? answer.cells
    : Array.from({ length: size }, () => null);
}

function outputName(fields: GridFields, output: string | null): string | null {
  if (fields.rule !== "alleles" || output === null) {
    return output;
  }

  if (output === "dominant") {
    return fields.traits.dominant;
  }

  return output === "recessive" ? fields.traits.recessive : output;
}

function useGridDescription(fields: GridFields): string {
  const t = useExtracted();

  const place = {
    columnLabel: fields.columns.label,
    columnValues: fields.columns.values.join(", "),
    rowLabel: fields.rows.label,
    rowValues: fields.rows.values.join(", "),
  };

  if (fields.rule === "alleles") {
    return t(
      "A Punnett square for {trait}: {rowParent} ({rowAlleles}) down the side, {columnParent} ({columnAlleles}) across the top.",
      {
        columnAlleles: fields.columns.values.join(""),
        columnParent: fields.columns.label,
        rowAlleles: fields.rows.values.join(""),
        rowParent: fields.rows.label,
        trait: fields.title,
      },
    );
  }

  return fields.rule === "sum"
    ? t(
        "{title}: {rowLabel} ({rowValues}) down the side, {columnLabel} ({columnValues}) across the top, each square their sum.",
        { ...place, title: fields.title },
      )
    : t(
        "{title}: {rowLabel} ({rowValues}) down the side, {columnLabel} ({columnValues}) across the top, each square their product.",
        { ...place, title: fields.title },
      );
}

/** The square is filled before the step asks about it, so its question waits for the last square. */
function fillsFirst({
  answer,
  content,
  fill,
  isLocked,
}: {
  answer: CombinationGridProps["answer"];
  content: Content;
  fill: GridFill;
  isLocked: boolean;
}): boolean {
  const isFilling = !isLocked && !completeFill(fill);
  return isFilling && answer === null && content.check.kind !== "interaction";
}

export function CombinationGridActivity({
  answer,
  content,
  labelId,
  onAnswerChange,
  phase,
}: CombinationGridProps) {
  const { fields } = content;
  const description = useGridDescription(fields);
  const cells = gridCells(fields);
  const right = expectedCells(content);
  const isAllele = fields.rule === "alleles";
  const traits = fields.rule === "alleles" ? fields.traits : null;
  const isReadOnly = phase === "explore" || !isFillable(fields);

  const [fill, setFill] = usePracticeState<GridFill>("fill", fillSchema, () =>
    isReadOnly ? right : initialFill(answer, cells.length),
  );

  const [activeCell, setActiveCell] = usePracticeState("activeCell", activeCellSchema, () =>
    nextEmptyCell(fill, null),
  );

  const isChecked = phase === "checked";
  const isLocked = isChecked || isReadOnly;
  const output = checkOutput(content);

  function handlePick(value: string) {
    if (activeCell === null) {
      return;
    }

    const next = fill.map((cell, index) => (index === activeCell ? value : cell));
    setFill(next);
    setActiveCell(nextEmptyCell(next, activeCell));

    if (content.check.kind !== "choice") {
      onAnswerChange(answerFor({ content, fill: next }));
    }
  }

  const counts = countedCells({ content, output, right });
  const counted = isChecked ? counts : null;

  function captionAt(checked: boolean): GridCaptionSays | null {
    if (!showsCaption({ counts: counts.size, fields, isChecked: checked, phase })) {
      return null;
    }

    return {
      counted: checked && content.check.kind !== "interaction" ? counts.size : null,
      expected: checked && !isReadOnly ? right : [],
    };
  }

  // The caption holds the room of what it says before and after the check, so the check moves nothing under it.
  const captionRoom = (phase === "explore" ? [false] : [false, true]).flatMap(
    (checked) => captionAt(checked) ?? [],
  );

  useCanvasQuestion(fillsFirst({ answer, content, fill, isLocked }));

  return (
    <ActivityCanvas className="gap-4" labelId={labelId}>
      <GridBoard
        activeCell={isLocked ? null : activeCell}
        cells={cells}
        checked={counted ? { counted, expected: right } : null}
        columnLabel={fields.columns.label}
        fill={isChecked && isReadOnly ? cells.map(() => null) : fill}
        holdsMiss={!isReadOnly}
        isAllele={isAllele}
        onSelectCell={isLocked ? null : setActiveCell}
        rowLabel={fields.rows.label}
        traits={traits}
      />

      {captionRoom.length > 0 && (
        <GridCaption
          fill={fill}
          outputName={outputName(fields, output)}
          room={captionRoom}
          says={captionAt(isChecked)}
          traits={traits}
        />
      )}

      {!isReadOnly && (
        <GridPalette
          activeCell={activeCell === null ? null : (cells[activeCell] ?? null)}
          rule={fields.rule}
          isLocked={isChecked}
          onPick={handlePick}
          options={cellOptions(fields, right)}
          traits={traits}
        />
      )}

      <ActivityTextAlternative>{description}</ActivityTextAlternative>
    </ActivityCanvas>
  );
}
