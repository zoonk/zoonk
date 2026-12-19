import { type ItemFormat } from "@zoonk/db";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { getExamChoiceFormat } from "../../library/exams/exam-choice-format";

export type PlacementQuickFormat = "multipleChoice" | "trueFalse";

export function getPlacementQuickFormat(
  structure: Pick<ExamStructure, "formats"> | null,
): PlacementQuickFormat {
  return getExamChoiceFormat(structure)?.kind ?? "multipleChoice";
}

/** The goal's own format always comes first. */
export function getQuickFormatOrder(quickFormat: PlacementQuickFormat): readonly ItemFormat[] {
  return quickFormat === "trueFalse"
    ? ["trueFalse", "multipleChoice"]
    : ["multipleChoice", "trueFalse"];
}
