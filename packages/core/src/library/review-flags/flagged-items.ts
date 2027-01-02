import "server-only";
import { type Filter, db, jsonAt, matching, min, sameAs, tables } from "@zoonk/db";
import { type PlacementQuickFormat } from "../../learner/placement/placement-quick-format";
import { toItemExam } from "../../lookahead/item-exam";
import { type ItemSetTarget } from "../../lookahead/item-set-targets";
import { loadLearnerBlueprint } from "../exams/words/learner-exam";
import { type FieldItemTarget } from "../items/field-items";
import { readItemSetTitle } from "../items/item-set-content";
import { ITEM_WRITING_SKILL_SELECT } from "../items/item-writing-skill";
import { lockItems } from "../items/lock-items";

const MAX_ITEM_REWRITES = 5;

function isSetFormat(format: string): format is PlacementQuickFormat {
  return format === "multipleChoice" || format === "trueFalse";
}

/**
 * A mock-only set and a skill's placement or exam-format questions are written only for a goal that
 * asks for them, so they're retired and the next goal that needs them writes new ones. `sourceId` is
 * the edition of the law or guideline the notice is about, null for a notice on another kind of source.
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
  const set = await db.query.itemSets.findFirst({
    where: { id: setId },
    with: {
      items: {
        columns: { format: true, id: true, skillId: true },
        orderBy: { setPosition: "asc" },
        where: { retiredAt: { isNull: true } },
      },
    },
  });

  const format = set?.items[0]?.format;

  if (!set || !format) {
    return null;
  }

  const itemIds = set.items.map((item) => item.id);

  if (set.heldFor || !isSetFormat(format)) {
    return { itemIds, kind: "retire", preparedAt };
  }

  const skillIds = [...new Set(set.items.map((item) => item.skillId))];

  const [skills, blueprint] = await Promise.all([
    db.query.skills.findMany({
      ...ITEM_WRITING_SKILL_SELECT,
      where: { id: { in: [...skillIds] } },
    }),
    loadLearnerBlueprint(set),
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
    (await db.query.skills.findFirst({
      columns: { ...ITEM_WRITING_SKILL_SELECT.columns, example: true },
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
    status: "open",
    ...(flagIds ? { id: { in: [...flagIds] } } : { rewriteFailedAt: { isNull: true } }),
  } satisfies Filter<"contentReviewFlags">;

  const where = {
    retiredAt: { isNull: true },
    reviewFlags: flags,
    sourceCitation: { isNull: true },
  } satisfies Filter<"items">;

  const key = {
    field: tables.items.field,
    organizationId: tables.items.organizationId,
    setId: tables.items.setId,
    skillId: tables.items.skillId,
    teamOnly: tables.items.teamOnly,
  };

  const order = [key.setId, key.field, key.skillId, key.organizationId, key.teamOnly];

  const keys = await db
    .select(key)
    .from(tables.items)
    .where(matching.items(where))
    .groupBy(...order)
    .orderBy(min(tables.items.createdAt), ...order)
    .limit(MAX_ITEM_REWRITES);

  if (keys.length === 0) {
    return [];
  }

  const flagged = await db.query.items.findMany({
    columns: {
      field: true,
      id: true,
      organizationId: true,
      setId: true,
      skillId: true,
      teamOnly: true,
    },
    orderBy: { createdAt: "asc" },
    where: {
      ...where,
      OR: keys.map(({ field, organizationId, setId, skillId, teamOnly }) => ({
        field: sameAs(field),
        organizationId: sameAs(organizationId),
        setId: sameAs(setId),
        skillId,
        teamOnly,
      })),
    },
    with: {
      reviewFlags: {
        columns: {},
        limit: 1,
        orderBy: { createdAt: "desc" },
        where: {
          ...flags,
          notice: {
            source: {
              OR: [
                { RAW: (row) => jsonAt(row.structure, ["topic"]).eq("guideline") },
                { RAW: (row) => jsonAt(row.structure, ["topic"]).eq("regulation") },
              ],
            },
          },
        },
        with: { notice: { columns: { sourceId: true } } },
      },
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
  await db.transaction(async (tx) => {
    const now = new Date();
    await lockItems(tx, itemIds);

    await tx
      .update(tables.items)
      .set({ retiredAt: now })
      .where(matching.items({ id: { in: [...itemIds] }, retiredAt: { isNull: true } }));

    await tx
      .update(tables.contentReviewFlags)
      .set({ resolvedAt: now, status: "rewritten" })
      .where(
        matching.contentReviewFlags({
          createdAt: { lte: preparedAt },
          itemId: { in: [...itemIds] },
          status: "open",
        }),
      );
  });
}
