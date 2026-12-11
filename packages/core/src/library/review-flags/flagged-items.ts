import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { type PlacementQuickFormat } from "../../learner/placement/placement-quick-format";
import { toItemExam } from "../../lookahead/item-exam";
import { type ItemSetTarget } from "../../lookahead/item-set-targets";
import { lockPlanSourceWrite, writePlanInputs } from "../_utils/plan-input-write";
import { loadLearnerBlueprint } from "../exams/words/learner-exam";
import { type FieldItemTarget } from "../items/field-items";
import { ITEM_WRITING_SKILL_SELECT } from "../items/item-writing-skill";

const MAX_ITEM_REWRITES = 5;

const SET_FORMATS = new Set<string>(["multipleChoice", "trueFalse"]);

/**
 * Flagged practice questions a drill rewrite doesn't cover, written again by their ordinary writer
 * from the guideline's current edition: a set whole, its shared text included, or a skill's
 * questions for a field. A mock-only set has no goal to write it for, so it's retired and the mock
 * supply writes new ones.
 */
export type FlaggedItemRewrite =
  | { itemIds: string[]; kind: "mockSet"; preparedAt: Date }
  | { itemIds: string[]; kind: "set"; preparedAt: Date; target: ItemSetTarget }
  | { itemIds: string[]; kind: "field"; preparedAt: Date; target: FieldItemTarget };

type FlaggedItem = { field: string | null; id: string; setId: string | null; skillId: string };

function readTitle(content: unknown): string | null {
  return isJsonObject(content) && typeof content.title === "string" ? content.title : null;
}

async function toSetRewrite({
  preparedAt,
  setId,
}: {
  preparedAt: Date;
  setId: string;
}): Promise<FlaggedItemRewrite | null> {
  const set = await prisma.itemSet.findUnique({
    include: {
      items: {
        orderBy: { setPosition: "asc" },
        select: { format: true, id: true, skillId: true },
        where: { retiredAt: null },
      },
    },
    where: { id: setId },
  });

  const format = set?.items[0]?.format;

  if (!set || !format) {
    return null;
  }

  const itemIds = set.items.map((item) => item.id);

  if (set.mockOnly || !SET_FORMATS.has(format)) {
    return { itemIds, kind: "mockSet", preparedAt };
  }

  const skillIds = [...new Set(set.items.map((item) => item.skillId))];

  const [skills, blueprint] = await Promise.all([
    prisma.skill.findMany({ select: ITEM_WRITING_SKILL_SELECT, where: { id: { in: skillIds } } }),
    set.examBlueprintId
      ? loadLearnerBlueprint({ examBlueprintId: set.examBlueprintId, language: set.language })
      : null,
  ]);

  const exam = blueprint ? toItemExam(blueprint) : null;

  return {
    itemIds,
    kind: "set",
    preparedAt,
    target: {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- SET_FORMATS checked the set's format is one a set is written in.
      format: format as PlacementQuickFormat,
      skills: skillIds.flatMap((skillId) => {
        const skill = skills.find((candidate) => candidate.id === skillId);
        return skill ? [{ ...skill, exam, usedSituations: [] }] : [];
      }),
      usedTitles: [readTitle(set.content) ?? ""].filter(Boolean),
    },
  };
}

async function toFieldRewrite({
  items,
  preparedAt,
}: {
  items: readonly FlaggedItem[];
  preparedAt: Date;
}): Promise<FlaggedItemRewrite | null> {
  const [first] = items;

  const skill =
    first &&
    (await prisma.skill.findUnique({
      select: { ...ITEM_WRITING_SKILL_SELECT, example: true },
      where: { id: first.skillId },
    }));

  if (!first?.field || !skill) {
    return null;
  }

  return {
    itemIds: items.map((item) => item.id),
    kind: "field",
    preparedAt,
    target: { field: first.field, skill, usedSituations: [] },
  };
}

/** Internal workflow bridge for the daily sweep and admin API. */
export async function listFlaggedItemRewrites({
  flagIds,
  preparedAt,
}: {
  flagIds?: readonly string[];
  preparedAt: Date;
}): Promise<FlaggedItemRewrite[]> {
  const flags = {
    status: "open" as const,
    ...(flagIds ? { id: { in: [...flagIds] } } : { rewriteFailedAt: null }),
  };

  const items = await prisma.item.findMany({
    orderBy: { createdAt: "asc" },
    select: { field: true, id: true, setId: true, skillId: true },
    where: {
      OR: [{ setId: { not: null } }, { field: { not: null } }],
      retiredAt: null,
      reviewFlags: { some: flags },
      sourceCitation: null,
    },
  });

  const setIds = [...new Set(items.flatMap((item) => item.setId ?? []))];

  const fields = [
    ...Map.groupBy(
      items.filter((item) => !item.setId),
      (item) => JSON.stringify([item.field, item.skillId]),
    ).values(),
  ];

  const rewrites = await Promise.all([
    ...setIds.map((setId) => toSetRewrite({ preparedAt, setId })),
    ...fields.map((group) => toFieldRewrite({ items: group, preparedAt })),
  ]);

  return rewrites.filter((rewrite) => rewrite !== null).slice(0, MAX_ITEM_REWRITES);
}

/**
 * Internal workflow bridge: once their questions are written again, the flagged ones are taken out
 * of the bank and their open flags close, written from the newer edition.
 */
export async function retireRewrittenItems({
  itemIds,
  preparedAt,
}: {
  itemIds: readonly string[];
  preparedAt: Date;
}): Promise<void> {
  await writePlanInputs(async (tx: TransactionClient) => {
    const retired = await tx.item.findMany({
      select: { examBlueprintId: true, skillId: true },
      where: { id: { in: [...itemIds] } },
    });

    await lockPlanSourceWrite(tx, {
      blueprintIds: [...new Set(retired.flatMap(({ examBlueprintId }) => examBlueprintId ?? []))],
      skillIds: [...new Set(retired.map(({ skillId }) => skillId))],
    });

    const now = new Date();

    await tx.item.updateMany({
      data: { retiredAt: now },
      where: { id: { in: [...itemIds] }, retiredAt: null },
    });

    await tx.contentReviewFlag.updateMany({
      data: { resolvedAt: now, status: "rewritten" },
      where: { createdAt: { lte: preparedAt }, itemId: { in: [...itemIds] }, status: "open" },
    });
  });
}
