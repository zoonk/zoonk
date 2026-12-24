import "server-only";
import { type Filter, and, jsonAt, or, prisma, related } from "@zoonk/db";
import { type PlacementQuickFormat } from "../../learner/placement/placement-quick-format";
import { toItemExam } from "../../lookahead/item-exam";
import { type ItemSetTarget } from "../../lookahead/item-set-targets";
import { loadLearnerBlueprint } from "../exams/words/learner-exam";
import { type FieldItemTarget } from "../items/field-items";
import { readItemSetTitle } from "../items/item-set-content";
import { ITEM_WRITING_SKILL } from "../items/item-writing-skill";
import { lockItems } from "../items/lock-items";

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
  const set = await prisma.orm.public.ItemSet.where({ id: setId })
    .include("items", (items) =>
      items
        .where({ retiredAt: null })
        .orderBy((entry) => entry.setPosition.asc())
        .select("format", "id", "skillId"),
    )
    .first();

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
    prisma.orm.public.Skill.where((skill) => skill.id.in(skillIds))
      .select(...ITEM_WRITING_SKILL)
      .all(),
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
    (await prisma.orm.public.Skill.where({ id: first.skillId })
      .select(...ITEM_WRITING_SKILL, "example")
      .first());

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

/** The groups waiting longest. One is waiting since its first question was written. */
export function pickOldestGroups<Group extends { firstCreatedAt: Date | null }>(
  groups: readonly Group[],
  limit: number,
): Group[] {
  return groups
    .toSorted((one, other) => Number(one.firstCreatedAt) - Number(other.firstCreatedAt))
    .slice(0, limit);
}

/** Internal workflow bridge for the daily sweep and admin API. */
export async function listFlaggedItemRewrites({
  flagIds,
  preparedAt,
}: {
  flagIds?: readonly string[];
  preparedAt: Date;
}): Promise<FlaggedItemRewrite[]> {
  const isOpen: Filter<"ContentReviewFlag"> = (flag) =>
    and(flag.status.eq("open"), flagIds ? flag.id.in([...flagIds]) : flag.rewriteFailedAt.isNull());

  const flaggedItems = prisma.orm.public.Item.where((item) =>
    and(item.retiredAt.isNull(), item.reviewFlags.some(isOpen), item.sourceCitation.isNull()),
  );

  const waiting = await flaggedItems
    .groupBy("setId", "field", "skillId", "organizationId", "teamOnly")
    .orderBy([
      (item) => item.setId.asc(),
      (item) => item.field.asc(),
      (item) => item.skillId.asc(),
      (item) => item.organizationId.asc(),
    ])
    .aggregate((group) => ({ firstCreatedAt: group.min("createdAt") }));

  const oldest = pickOldestGroups(waiting, MAX_ITEM_REWRITES);

  const flagged = await flaggedItems
    .where((item) =>
      or(
        ...oldest.map(({ field, organizationId, setId, skillId, teamOnly }) =>
          and(
            item.field.eq(field),
            item.organizationId.eq(organizationId),
            item.setId.eq(setId),
            item.skillId.eq(skillId),
            item.teamOnly.eq(teamOnly),
          ),
        ),
      ),
    )
    .orderBy((item) => item.createdAt.asc())
    .select("field", "id", "organizationId", "setId", "skillId", "teamOnly")
    .include("reviewFlags", (flags) =>
      flags
        .where(isOpen)
        .where((flag) =>
          flag.notice.some((notice) =>
            notice.source.some((source, tools) =>
              jsonAt(tools, source.structure, ["topic"]).eq("guideline"),
            ),
          ),
        )
        .orderBy((flag) => flag.createdAt.desc())
        .limit(1)
        .select("id")
        .include("notice", (notice) => notice.select("sourceId")),
    )
    .all();

  const items: FlaggedItem[] = flagged.map(({ reviewFlags: [flag], ...item }) => ({
    ...item,
    sourceId: flag ? related(flag.notice).sourceId : null,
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
  await prisma.transaction(async (tx) => {
    const now = new Date();
    await lockItems(tx, itemIds);

    await tx.orm.public.Item.where((row) =>
      and(row.id.in([...itemIds]), row.retiredAt.isNull()),
    ).updateAndCount({ retiredAt: now });

    await tx.orm.public.ContentReviewFlag.where((row) =>
      and(row.createdAt.lte(preparedAt), row.itemId.in([...itemIds]), row.status.eq("open")),
    ).updateAndCount({ resolvedAt: now, status: "rewritten" });
  });
}
