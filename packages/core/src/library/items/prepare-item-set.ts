import { type WrittenItemSet, toSetItem } from "@zoonk/ai/tasks/items/write-item-set";
import { type LibraryProvenance } from "../_utils/library-rows";
import { type DataTables, toTableSourceVersion } from "../quality/_utils/table-cells";
import { type ItemSetToStore, type WrittenSetItem } from "./create-item-set";
import {
  type DrawnItemSet,
  MIN_SET_QUESTIONS,
  checkWrittenItemSet,
  drawWrittenItemSet,
  repairWrittenItemSet,
} from "./item-set-checks";
import { type ItemSetContent } from "./item-set-content";

function toSetContent(set: DrawnItemSet): ItemSetContent<"case" | "chart" | "text"> {
  const { text, title, visual } = set;

  return set.kind === "chart" && visual
    ? { source: null, text: text.trim() || null, title, visual }
    : { source: null, text, title };
}

/** Null when the set fails its checks; otherwise its stimulus with the questions that passed. */
export function prepareWrittenItemSet({
  examBlueprintId,
  format,
  language,
  optionCount = null,
  provenance,
  skillIds,
  tables = [],
  optionLanguage = null,
  written,
}: {
  examBlueprintId: string | null;
  format: "multipleChoice" | "trueFalse";
  language: string;
  optionCount?: number | null;
  provenance: LibraryProvenance;
  skillIds: readonly string[];
  optionLanguage?: string | null;
  /** The confirmed tables the writer read in `DATA`; a chart drawn from one is filled from it. */
  tables?: DataTables;
  written: WrittenItemSet;
}): ItemSetToStore<WrittenSetItem> | null {
  const drawn = drawWrittenItemSet({ set: repairWrittenItemSet(written), tables });
  const { set } = drawn;
  const check = checkWrittenItemSet({ set, skillCount: skillIds.length });

  if (drawn.problems.length > 0 || check.set.length > 0) {
    return null;
  }

  return {
    content: toSetContent(set),
    examBlueprintId,
    items: set.questions.flatMap((question, index) =>
      check.questions[index]?.length === 0
        ? [{ format, item: toSetItem(question), skillId: skillIds[question.skill - 1] ?? "" }]
        : [],
    ),
    kind: set.kind,
    language,
    minItems: MIN_SET_QUESTIONS,
    optionCount,
    optionLanguage,
    provenance,
    source: drawn.table ? toTableSourceVersion(drawn.table) : null,
  };
}
