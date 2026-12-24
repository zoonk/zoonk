import "server-only";
import {
  type ContentAudience,
  type Filter,
  type ItemFormat,
  type TransactionClient,
  and,
  countRows,
  not,
  or,
  prisma,
  related,
} from "@zoonk/db";
import { findFullCompanies } from "../../brands/billing/full-bills";
import {
  type StatuteArticleText,
  isStatuteSource,
  splitStatuteArticles,
  toStatuteShortName,
} from "../../exams/statutes/statute-articles";
import { isWrittenByCompany } from "../lessons/company-written";
import {
  type FlaggedItemRewrite,
  listFlaggedItemRewrites,
  pickOldestGroups,
} from "./flagged-items";

const MAX_FLAGGED_LESSONS = 10;
const MAX_DRILL_GROUPS = 10;

type DrillFormat = Extract<ItemFormat, "multipleChoice" | "trueFalse" | "typed">;

const STYLE_BY_FORMAT = { multipleChoice: "fgv", trueFalse: "cebraspe", typed: "typed" } as const;

export type FlaggedDrillGroup = {
  article: StatuteArticleText;
  citation: string;
  country: string | null;
  format: DrillFormat;
  itemIds: string[];
  language: string;
  preparedAt: Date;
  practitioner: boolean;
  law: { shortName: string; title: string; url: string | null };
  sourceHash: string;
  sourceId: string;
  style: (typeof STYLE_BY_FORMAT)[DrillFormat];
};

export type FlaggedContent = {
  drillGroups: FlaggedDrillGroup[];
  itemRewrites: FlaggedItemRewrite[];
  lessonIds: string[];
};

type FlaggedItem = {
  examBlueprint: { country: string | null } | null;
  format: ItemFormat;
  id: string;
  language: string;
  source: { id: string; title: string; url: string | null } | null;
  skill: { audience: ContentAudience | null };
  sourceCitation: string | null;
};

function isDrillFormat(format: ItemFormat): format is DrillFormat {
  return format in STYLE_BY_FORMAT;
}

function readArticleReference(citation: string): string {
  return citation.split(",").at(-1)?.trim() ?? citation;
}

type LawText = { contentHash: string; text: string };

function toDrillGroup({
  items,
  laws,
  preparedAt,
}: {
  items: readonly FlaggedItem[];
  laws: ReadonlyMap<string, LawText>;
  preparedAt: Date;
}): FlaggedDrillGroup | null {
  const [first] = items;
  const source = first?.source;
  const law = source && laws.get(source.id);

  if (!first?.sourceCitation || !source || !law || !isDrillFormat(first.format)) {
    return null;
  }

  const reference = readArticleReference(first.sourceCitation);

  const article = splitStatuteArticles(law.text).find(
    (candidate) => candidate.reference === reference,
  );

  if (!article) {
    return null;
  }

  return {
    article,
    citation: first.sourceCitation,
    country: first.examBlueprint?.country ?? null,
    format: first.format,
    itemIds: items.map((item) => item.id),
    language: first.language,
    law: { shortName: toStatuteShortName(source.title), title: source.title, url: source.url },
    practitioner: first.skill.audience === "practitioner",
    preparedAt,
    sourceHash: law.contentHash,
    sourceId: source.id,
    style: STYLE_BY_FORMAT[first.format],
  };
}

async function toDrillGroups({
  items,
  preparedAt,
}: {
  items: readonly FlaggedItem[];
  preparedAt: Date;
}): Promise<FlaggedDrillGroup[]> {
  const drills = items.filter(
    (item) => item.source && isStatuteSource({ title: item.source.title, url: item.source.url }),
  );

  const sources = await prisma.orm.public.Source.where((row) =>
    row.id.in([...new Set(drills.flatMap((item) => item.source?.id ?? []))]),
  )
    .select("contentHash", "extractedText", "id")
    .all();

  const laws = new Map(
    sources.map((source) => [
      source.id,
      { contentHash: source.contentHash, text: source.extractedText ?? "" },
    ]),
  );

  const groups = Map.groupBy(drills, (item) =>
    JSON.stringify([
      item.source?.id,
      item.sourceCitation,
      item.format,
      item.skill.audience,
      item.language,
      item.examBlueprint?.country,
    ]),
  );

  return [...groups.values()].flatMap(
    (group) => toDrillGroup({ items: group, laws, preparedAt }) ?? [],
  );
}

/**
 * A company's lessons wait while its limit is full, and leave this run's places to the others. One it
 * wrote itself is never written over unasked.
 */
async function listFlaggedLessons(openFlags: Filter<"ContentReviewFlag">) {
  const isFlagged: Filter<"Lesson"> = (lesson, tools) =>
    and(
      not(lesson.organization.some((organization) => organization.hiddenFrom.some())),
      not(isWrittenByCompany(lesson, tools)),
      lesson.contentStatus.eq("completed"),
      lesson.reviewFlags.some(openFlags),
    );

  const owners = await prisma.orm.public.Lesson.where(isFlagged)
    .where((lesson) => lesson.organizationId.isNotNull())
    .distinct("organizationId")
    .select("organizationId")
    .all();

  const full = await findFullCompanies(owners.flatMap((owner) => owner.organizationId ?? []));

  return prisma.orm.public.Lesson.where((row, tools) =>
    and(
      isFlagged(row, tools),
      or(row.organizationId.isNull(), row.organizationId.notIn([...full])),
    ),
  )
    .orderBy((row) => row.updatedAt.asc())
    .limit(MAX_FLAGGED_LESSONS)
    .select("id")
    .all();
}

/** Internal workflow bridge for the daily sweep and admin API. */
export async function prepareFlaggedContent({
  flagIds,
}: { flagIds?: readonly string[] } = {}): Promise<FlaggedContent> {
  const preparedAt = new Date();

  const openFlags: Filter<"ContentReviewFlag"> = (flag) =>
    and(flag.status.eq("open"), ...(flagIds ? [flag.id.in([...flagIds])] : []));

  const isFlaggedDrill: Filter<"Item"> = (item) =>
    and(
      item.format.in(["multipleChoice", "trueFalse", "typed"]),
      item.reviewFlags.some((flag, tools) =>
        and(openFlags(flag, tools), ...(flagIds ? [] : [flag.rewriteFailedAt.isNull()])),
      ),
      item.sourceCitation.isNotNull(),
    );

  const [lessons, groups] = await Promise.all([
    listFlaggedLessons(openFlags),
    prisma.orm.public.Item.where(isFlaggedDrill)
      .groupBy("sourceId", "sourceCitation", "format")
      .orderBy([
        (item) => item.sourceId.asc(),
        (item) => item.sourceCitation.asc(),
        (item) => item.format.asc(),
      ])
      .aggregate((drills) => ({ firstCreatedAt: drills.min("createdAt") })),
  ]);

  const oldest = pickOldestGroups(groups, MAX_DRILL_GROUPS);

  const rows = await prisma.orm.public.Item.where(isFlaggedDrill)
    .where((item) =>
      or(
        ...oldest.map(({ format, sourceCitation, sourceId }) =>
          and(
            item.format.eq(format),
            item.sourceCitation.eq(sourceCitation),
            item.sourceId.eq(sourceId),
          ),
        ),
      ),
    )
    .orderBy((item) => item.id.asc())
    .select("format", "id", "language", "sourceCitation")
    .include("examBlueprint", (exam) => exam.select("country"))
    .include("skill", (skill) => skill.select("audience"))
    .include("source", (source) => source.select("id", "title", "url"))
    .all();

  const items = rows.map(({ skill, ...item }) => ({ ...item, skill: related(skill) }));

  const drillGroups = await toDrillGroups({ items, preparedAt });
  const grouped = new Set(drillGroups.flatMap((group) => group.itemIds));

  await recordFailedDrillRewrites({
    itemIds: items.filter((item) => !grouped.has(item.id)).map((item) => item.id),
    preparedAt,
  });

  return {
    drillGroups: drillGroups.slice(0, MAX_DRILL_GROUPS),
    itemRewrites: await listFlaggedItemRewrites({ flagIds, preparedAt }),
    lessonIds: lessons.map((lesson) => lesson.id),
  };
}

export function countOpenReviewFlags(): Promise<number> {
  return countRows(prisma.orm.public.ContentReviewFlag.where({ status: "open" }));
}

export function recordFailedDrillRewrites({
  itemIds,
  preparedAt,
  tx = prisma,
}: {
  itemIds: readonly string[];
  preparedAt: Date;
  tx?: Pick<TransactionClient, "orm">;
}): Promise<number> {
  return tx.orm.public.ContentReviewFlag.where((flag) =>
    and(flag.createdAt.lte(preparedAt), flag.itemId.in([...itemIds]), flag.status.eq("open")),
  ).updateAndCount({ rewriteFailedAt: new Date() });
}
