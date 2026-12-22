import { type OptionSelect } from "@zoonk/ai/tasks/items/item-schemas";
import { type WorkField, isWorkField } from "@zoonk/ai/tasks/items/work-fields";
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
const IN_BANK = { retiredAt: null } as const;

/** For a question already asked, which stays answerable once retired from the bank. */
export function getAskedItemFilter({
  bank,
  examBlueprintId = null,
  field = null,
  inSets = false,
  keepIds = [],
  userId,
  includeMockReserve,
}: ItemAudience) {
  const kept = keepIds.length > 0 ? [{ id: { in: [...keepIds] } }] : [];

  const reserve = includeMockReserve
    ? []
    : [
        {
          OR: [
            { mockOnly: false },
            ...(userId
              ? [
                  {
                    AND: [
                      { mockUses: { some: { mockExam: { status: "finished" as const }, userId } } },
                      { attempts: { some: { mockExam: { status: "finished" as const }, userId } } },
                    ],
                  },
                ]
              : []),
          ],
        },
      ];

  return {
    AND: [
      getBankFilter(bank),
      ...reserve,
      { OR: [{ field: null }, ...(field ? [{ field }] : []), ...kept] },
      {
        OR: [{ examBlueprintId: null }, ...(examBlueprintId ? [{ examBlueprintId }] : []), ...kept],
      },
      ...(inSets ? [] : [{ OR: [{ setId: null }, ...kept] }]),
    ],
  };
}

export function getPickFilter(picks: readonly OptionSelect[]) {
  return {
    OR: [
      { format: { not: "multipleChoice" as const } },
      ...picks.map((select) => ({ content: { equals: select, path: ["select"] } })),
    ],
  };
}

export function getItemAudienceFilter({ picks, ...audience }: ItemAudience) {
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
  const visible = { visibility: "public" as const };

  return {
    AND: [
      ...getPublicMaterialFilters(),
      { OR: [{ sourceId: null }, { source: { is: visible } }] },
      { skill: visible },
      { OR: [{ setId: null }, { set: { is: { AND: getPublicMaterialFilters() } } }] },
    ],
  };
}

export function getPublicMaterialFilters() {
  const visible = { visibility: "public" as const };

  return [
    { OR: [{ mediaAssetId: null }, { mediaAsset: { is: visible } }] },
    { OR: [{ examBlueprintId: null }, { examBlueprint: { is: visible } }] },
  ];
}
