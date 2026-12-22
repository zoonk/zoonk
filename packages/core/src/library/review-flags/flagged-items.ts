import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { type PlacementQuickFormat } from "../../learner/placement/placement-quick-format";
import { toItemExam } from "../../lookahead/item-exam";
import { type ItemSetTarget } from "../../lookahead/item-set-targets";
import { lockPlanSourceWrite, writePlanInputs } from "../_utils/plan-input-write";
import { loadLearnerBlueprint } from "../exams/words/learner-exam";
import { type FieldItemTarget } from "../items/field-items";
import { readItemSetTitle } from "../items/item-set-content";
import { ITEM_WRITING_SKILL_SELECT } from "../items/item-writing-skill";

const MAX_ITEM_REWRITES = 5;

function isSetFormat(format: string): format is PlacementQuickFormat {
  return format === "multipleChoice" || format === "trueFalse";
}

/**
 * A mock-only set and a skill's placement or exam-format questions are written only for a goal that
 * asks for them, so they're retired and the next goal that needs them writes new ones. `sourceId` is
 * the guideline edition the notice is about, null for a notice on another kind of source.
 */
export type FlaggedItemRewrite =
  | { itemIds: string[]; kind: "retire"; preparedAt: Date }
  | {
      itemIds: string[];
      kind: "set";
      preparedAt: Date;
      sourceId: string | null;
      target: ItemSetTarget;
    }
  | {
      itemIds: string[];
      kind: "field";
      preparedAt: Date;
      sourceId: string | null;
      target: FieldItemTarget;
    };

type FlaggedItem = {
  field: string | null;
  id: string;
  organizationId: string | null;
  setId: string | null;
  skillId: string;
  sourceId: string | null;
  teamOnly: boolean;
};

function readNoticeSource(items: readonly FlaggedItem[]): string | null {
  return items.find((item) => item.sourceId)?.sourceId ?? null;
}

async function toSetRewrite({
  preparedAt,
  setId,
  sourceId,
}: {
  preparedAt: Date;
  setId: string;
  sourceId: string | null;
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

  if (set.mockOnly || !isSetFormat(format)) {
    return { itemIds, kind: "retire", preparedAt };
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
    sourceId,
    target: {
      format,
      skills: skillIds.flatMap((skillId) => {
        const skill = skills.find((candidate) => candidate.id === skillId);
        return skill ? [{ ...skill, exam, usedSituations: [] }] : [];
      }),
      usedTitles: [readItemSetTitle(set.content) ?? ""].filter(Boolean),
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
  const itemIds = items.map((item) => item.id);

  if (first && !first.field) {
    return { itemIds, kind: "retire", preparedAt };
  }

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
    itemIds,
    kind: "field",
    preparedAt,
    sourceId: readNoticeSource(items),
    target: {
      contentOwner: { organizationId: first.organizationId, teamOnly: first.teamOnly },
      field: first.field,
      skill,
      usedSituations: [],
    },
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

  const where = { retiredAt: null, reviewFlags: { some: flags }, sourceCitation: null };

  const keys = await prisma.item.groupBy({
    by: ["setId", "field", "skillId", "organizationId", "teamOnly"],
    orderBy: [
      { _min: { createdAt: "asc" } },
      { setId: "asc" },
      { field: "asc" },
      { skillId: "asc" },
      { organizationId: "asc" },
      { teamOnly: "asc" },
    ],
    take: MAX_ITEM_REWRITES,
    where,
  });

  const flagged = await prisma.item.findMany({
    orderBy: { createdAt: "asc" },
    select: {
      field: true,
      id: true,
      organizationId: true,
      reviewFlags: {
        orderBy: { createdAt: "desc" },
        select: { notice: { select: { sourceId: true } } },
        take: 1,
        where: {
          ...flags,
          notice: { source: { structure: { equals: "guideline", path: ["topic"] } } },
        },
      },
      setId: true,
      skillId: true,
      teamOnly: true,
    },
    where: {
      ...where,
      OR: keys.map(({ field, organizationId, setId, skillId, teamOnly }) => ({
        field,
        organizationId,
        setId,
        skillId,
        teamOnly,
      })),
    },
  });

  const items: FlaggedItem[] = flagged.map(({ reviewFlags, ...item }) => ({
    ...item,
    sourceId: reviewFlags[0]?.notice.sourceId ?? null,
  }));

  const groups = [
    ...Map.groupBy(
      items,
      (item) =>
        item.setId ??
        JSON.stringify([item.field, item.skillId, item.organizationId, item.teamOnly]),
    ).values(),
  ].slice(0, MAX_ITEM_REWRITES);

  const rewrites = await Promise.all(
    groups.map((group) => {
      const setId = group[0]?.setId;

      return setId
        ? toSetRewrite({ preparedAt, setId, sourceId: readNoticeSource(group) })
        : toFieldRewrite({ items: group, preparedAt });
    }),
  );

  return rewrites.filter((rewrite) => rewrite !== null);
}

/** Internal workflow bridge: call once the flagged questions are written again. */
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
