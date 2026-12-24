import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { ITEM_PROMPT_KEYS } from "@/lib/item-label";
import {
  type Filter,
  type ItemFormat,
  countRows,
  likePattern,
  or,
  prisma,
  related,
} from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";

/** Matches a question's own words (its `question`, or the claim a true-or-false one states) or its skill's name. */
function matchesSearch(search: string): Filter<"Item"> {
  const inPrompt = likePattern.contains(search);
  const inSkillName = likePattern.contains(normalizeString(search));

  return (item, { fns }) =>
    or(
      ...ITEM_PROMPT_KEYS.map((key) =>
        fns.raw`(jsonb_typeof(${item.content} -> ${key}::text) = 'string' AND ${item.content} ->> ${key}::text ILIKE ${inPrompt}::text)`.returns(
          "pg/bool@1",
        ),
      ),
      item.skill.some((skill) => skill.normalizedName.like(inSkillName)),
    );
}

const cachedListItems = cacheAdminData(
  async (
    limit: number,
    offset: number,
    format?: ItemFormat,
    language?: string,
    search?: string,
  ) => {
    const matching = prisma.orm.public.Item.with(
      (items) => format !== undefined && items.where({ format }),
    )
      .with((items) => language !== undefined && items.where({ language }))
      .with((items) => search && items.where(matchesSearch(search)));

    const [items, total] = await Promise.all([
      matching
        .orderBy([(item) => item.createdAt.desc(), (item) => item.id.desc()])
        .offset(offset)
        .limit(limit)
        .include("examBlueprint", (exam) => exam.select("id", "name"))
        .include("skill", (skill) => skill.select("id", "name"))
        .all(),
      countRows(matching),
    ]);

    return { items: items.map((item) => ({ ...item, skill: related(item.skill) })), total };
  },
);

export type ListedItem = Awaited<ReturnType<typeof listItems>>["items"][number];

export async function listItems({
  format,
  language,
  limit,
  offset,
  search,
}: {
  format?: ItemFormat;
  language?: string;
  limit: number;
  offset: number;
  search?: string;
}) {
  return cachedListItems(limit, offset, format, language, search);
}
