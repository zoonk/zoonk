import { type OptionSelect } from "@zoonk/ai/tasks/items/item-schemas";
import { type WorkField, isWorkField } from "@zoonk/ai/tasks/items/work-fields";
import { type Filter, and, jsonAt, or } from "@zoonk/db";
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

/** For a question already asked, which stays answerable once retired from the bank. */
export function getAskedItemFilter({
  bank,
  examBlueprintId = null,
  field = null,
  inSets = false,
  keepIds = [],
  userId,
  includeMockReserve,
}: ItemAudience): Filter<"Item"> {
  return (item, tools) => {
    const kept = keepIds.length > 0 ? [item.id.in([...keepIds])] : [];

    const reserve = includeMockReserve
      ? []
      : [
          or(
            item.mockOnly.eq(false),
            ...(userId
              ? [
                  and(
                    item.mockUses.some((use) =>
                      and(use.mockExam.some({ status: "finished" }), use.userId.eq(userId)),
                    ),
                    item.attempts.some((attempt) =>
                      and(attempt.mockExam.some({ status: "finished" }), attempt.userId.eq(userId)),
                    ),
                  ),
                ]
              : []),
          ),
        ];

    return and(
      getBankFilter(bank)(item, tools),
      ...reserve,
      or(item.field.isNull(), ...(field ? [item.field.eq(field)] : []), ...kept),
      or(
        item.examBlueprintId.isNull(),
        ...(examBlueprintId ? [item.examBlueprintId.eq(examBlueprintId)] : []),
        ...kept,
      ),
      ...(inSets ? [] : [or(item.setId.isNull(), ...kept)]),
    );
  };
}

export function getPickFilter(picks: readonly OptionSelect[]): Filter<"Item"> {
  return (item, tools) =>
    or(
      item.format.neq("multipleChoice"),
      ...picks.map((select) => jsonAt(tools, item.content, ["select"]).eq(select)),
    );
}

/** New picks skip a retired question, even a kept one, such as a mistake's original. */
export function getItemAudienceFilter({ picks, ...audience }: ItemAudience): Filter<"Item"> {
  return (item, tools) =>
    and(
      getAskedItemFilter(audience)(item, tools),
      item.retiredAt.isNull(),
      ...(picks ? [getPickFilter(picks)(item, tools)] : []),
    );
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

type MaterialRow = Pick<
  Parameters<Filter<"Item">>[0],
  "examBlueprint" | "examBlueprintId" | "mediaAsset" | "mediaAssetId"
>;

/** A question or a set whose picture or recording and exam are everyone's. */
export function hasPublicMaterial(row: MaterialRow) {
  return and(
    or(row.mediaAssetId.isNull(), row.mediaAsset.some({ visibility: "public" })),
    or(row.examBlueprintId.isNull(), row.examBlueprint.some({ visibility: "public" })),
  );
}

export function getPublicItemFilter(): Filter<"Item"> {
  return (item) =>
    and(
      hasPublicMaterial(item),
      or(item.sourceId.isNull(), item.source.some({ visibility: "public" })),
      item.skill.some({ visibility: "public" }),
      or(
        item.setId.isNull(),
        item.set.some((set) => hasPublicMaterial(set)),
      ),
    );
}
