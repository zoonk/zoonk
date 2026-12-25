import { type OptionSelect } from "@zoonk/ai/tasks/items/item-schemas";
import { type WorkField, isWorkField } from "@zoonk/ai/tasks/items/work-fields";
import { type Filter, jsonAt } from "@zoonk/db";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { type QuestionBank, getBankFilter } from "./question-bank";

const FIELD_PURPOSES = new Set(["careerChange", "work"]);

export type GoalFieldInput = {
  purpose: "careerChange" | "work";
  role: string | null;
  targetRole: string | null;
  tasks: string | null;
};

function isFieldPurpose(value: unknown): value is GoalFieldInput["purpose"] {
  return typeof value === "string" && FIELD_PURPOSES.has(value);
}

export function getGoalFieldInput(details: unknown): GoalFieldInput | null {
  if (!isJsonObject(details) || !isFieldPurpose(details.purpose)) {
    return null;
  }

  const input = {
    purpose: details.purpose,
    role: getString(details, "role"),
    targetRole: getString(details, "targetPosition"),
    tasks: getString(details, "tasks"),
  };

  const hasJob =
    input.purpose === "careerChange"
      ? Boolean(input.targetRole)
      : Boolean(input.role ?? input.tasks);

  return hasJob ? input : null;
}

export function getGoalField(details: unknown): WorkField | null {
  if (!isJsonObject(details) || !isFieldPurpose(details.purpose)) {
    return null;
  }

  return isWorkField(details.field) ? details.field : null;
}

type ItemAudience = {
  bank: QuestionBank;
  examBlueprintId?: string | null;
  field?: string | null;
  inSets?: boolean;
  includeMockReserve?: boolean;
  /** Practice's picks (`getPracticePicks`); a test leaves it out to ask every pick its questions have. */
  picks?: readonly OptionSelect[];
  userId?: string | null;
  keepIds?: readonly string[];
};

/** New picks skip a retired question, even a kept one, such as a mistake's original. */
const IN_BANK = { retiredAt: { isNull: true } } satisfies Filter<"items">;

const FREE = {
  exam: { examBlueprintId: { isNull: true } },
  field: { field: { isNull: true } },
  mock: { mockOnly: false },
  set: { setId: { isNull: true } },
} satisfies Record<string, Filter<"items">>;

/** A mock's own question joins practice once its learner finished the mock that asked it. */
function askedInFinishedMock(userId: string): Filter<"items"> {
  return {
    attempts: { mockExam: { status: "finished" }, userId },
    mockUses: { mockExam: { status: "finished" }, userId },
  };
}

/** For a question already asked, which stays answerable once retired from the bank. */
export function getAskedItemFilter({
  bank,
  examBlueprintId = null,
  field = null,
  inSets = false,
  keepIds = [],
  userId,
  includeMockReserve,
}: ItemAudience): { AND: Filter<"items">[] } {
  const kept: Filter<"items">[] = keepIds.length > 0 ? [{ id: { in: [...keepIds] } }] : [];

  return {
    AND: [
      getBankFilter(bank),
      ...(includeMockReserve
        ? []
        : [{ OR: [FREE.mock, ...(userId ? [askedInFinishedMock(userId)] : [])] }]),
      { OR: [FREE.field, ...(field ? [{ field }] : []), ...kept] },
      { OR: [FREE.exam, ...(examBlueprintId ? [{ examBlueprintId }] : []), ...kept] },
      ...(inSets ? [] : [{ OR: [FREE.set, ...kept] }]),
    ],
  };
}

export function getPickFilter(picks: readonly OptionSelect[]): Filter<"items"> {
  return {
    OR: [
      { format: { ne: "multipleChoice" } },
      ...picks.map((select): Filter<"items"> => ({
        RAW: (row) => jsonAt(row.content, ["select"]).eq(select),
      })),
    ],
  };
}

export function getItemAudienceFilter({ picks, ...audience }: ItemAudience): Filter<"items"> {
  return {
    AND: [...getAskedItemFilter(audience).AND, IN_BANK, ...(picks ? [getPickFilter(picks)] : [])],
  };
}

export function getFieldRank({
  field,
  itemField,
}: {
  field: string | null;
  itemField: string | null;
}): number {
  return field !== null && itemField === field ? 0 : 1;
}

export function getPublicItemFilter() {
  const visible = { visibility: "public" } satisfies Filter<"sources">;

  return {
    AND: [
      ...getPublicMaterialFilters(),
      { OR: [{ sourceId: { isNull: true } }, { source: visible }] },
      { skill: visible },
      { OR: [{ setId: { isNull: true } }, { set: { AND: getPublicMaterialFilters() } }] },
    ],
  } satisfies Filter<"items">;
}

export function getPublicMaterialFilters() {
  const visible = { visibility: "public" } satisfies Filter<"sources">;

  return [
    { OR: [{ mediaAssetId: { isNull: true } }, { mediaAsset: visible }] },
    { OR: [{ examBlueprintId: { isNull: true } }, { examBlueprint: visible }] },
  ] satisfies Filter<"items">[];
}
