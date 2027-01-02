import "server-only";
import {
  ContentStage,
  type Filter,
  type Item,
  and,
  count,
  db,
  matching,
  sql,
  tables,
} from "@zoonk/db";
import { z } from "zod";
import { LIBRARY_OWNER } from "../_utils/content-organization";
import { type ParsedItemContent, parseItemContent } from "./item-content";
import { getItemAudienceFilter, getPublicItemFilter } from "./item-field";
import { ITEM_IMAGE_INCLUDE } from "./item-image";
import { getBankFilter, lessonBank } from "./question-bank";

/** Code grades each of these alone, so practice never waits for a person. */
const FORMATS = ["matchPairs", "multipleChoice", "numeric", "order", "trueFalse"] as const;
const MOST_ON_A_SKILL = 80;
/** On everything learned right before it, of which a practice asks two. */
const MOST_BEFORE = 40;

/** Null is zoonk.com's own, for teens and adults. */
const EVERY_STAGE = [null, ...Object.values(ContentStage)];

/** A question that's gone isn't copied, and one of a set would lose the text it shares. */
const COPIED = {
  field: { isNull: true },
  retiredAt: { isNull: true },
  setId: { isNull: true },
} satisfies Filter<"items">;

/**
 * One that's heard has every picture it asked for, since a child answers by touching them. One to be checked again is as
 * good as not drawn.
 */
const IS_DRAWN = {
  RAW: (row) => sql`NOT EXISTS (
    SELECT FROM jsonb_path_query(${row.content}, '$.**.assetId') AS asked(id)
      LEFT JOIN media_assets asset
        ON asset.id = (asked.id #>> '{}')::uuid AND asset.check_owed_at IS NULL
    WHERE asset.id IS NULL
  )`,
} satisfies Filter<"items">;

/** Checked questions of Zoonk's own library, written for these ages, open to anyone and in use. */
function askableWhere(
  stages: readonly (ContentStage | null)[] = EVERY_STAGE,
  examBlueprintId: string | null = null,
) {
  const byStage = stages.map((stage) => {
    const audience = getItemAudienceFilter({
      bank: lessonBank({ owner: LIBRARY_OWNER, stage }),
      examBlueprintId,
      // A mock's own questions are the ones with the exam's shape.
      includeMockReserve: examBlueprintId !== null,
    });

    return stage === "firstReaders" ? { AND: [audience, IS_DRAWN] } : audience;
  });

  return {
    AND: [{ OR: byStage }, getPublicItemFilter()],
    format: { in: [...FORMATS] },
  } satisfies Filter<"items">;
}

export type PracticeCandidate = Pick<Item, "difficulty" | "format" | "id" | "skillId" | "stage">;

/** A skill open to anyone, with what's learned right before it. */
async function readWithBefore(skillId: string) {
  const skill = await db.query.skills.findFirst({
    columns: { language: true, name: true },
    where: { id: skillId, visibility: "public" },
    with: { prerequisites: { columns: { prerequisiteId: true } } },
  });

  return skill
    ? {
        before: skill.prerequisites.map(({ prerequisiteId }) => prerequisiteId),
        language: skill.language,
        name: skill.name,
      }
    : null;
}

/**
 * A skill with the questions practice on it picks from: its own, and apart from them those on what's learned right
 * before it. They're of one age, the first of `stages` the skill itself has a question for.
 */
export async function readPracticeSkill({
  formats = FORMATS,
  skillId,
  stages,
}: {
  /** Fewer than every kind, such as those a paper card can answer. */
  formats?: readonly (typeof FORMATS)[number][];
  skillId: string;
  stages: readonly (ContentStage | null)[];
}): Promise<{ candidates: PracticeCandidate[]; name: string } | null> {
  const skill = await readWithBefore(skillId);

  if (!skill) {
    return null;
  }

  const { before, language, name } = skill;
  const askable = { format: { in: [...formats] }, language };

  const written = await db
    .selectDistinct({ stage: tables.items.stage })
    .from(tables.items)
    .where(matching.items({ ...askableWhere(stages), ...askable, skillId }));

  const own = stages.find((stage) => written.some((row) => row.stage === stage));

  if (own === undefined) {
    return { candidates: [], name };
  }

  const read = (skillIds: string[], limit: number) =>
    db.query.items.findMany({
      columns: { difficulty: true, format: true, id: true, skillId: true, stage: true },
      limit,
      orderBy: { id: "asc" },
      where: { ...askableWhere([own]), ...askable, skillId: { in: skillIds } },
    });

  const found = await Promise.all([read([skillId], MOST_ON_A_SKILL), read(before, MOST_BEFORE)]);
  return { candidates: found.flat(), name };
}

/** The skill these questions are practice on. Null when one of them isn't `readPracticeSkill`'s to pick, at any age. */
export async function findPracticeSkill({
  itemIds,
  skillId,
}: {
  itemIds: readonly string[];
  skillId: string;
}): Promise<{ name: string } | null> {
  const skill = await readWithBefore(skillId);

  if (!skill) {
    return null;
  }

  const { before, language, name } = skill;
  const ids = [...new Set(itemIds)];

  const askable = await db.$count(
    tables.items,
    matching.items({
      ...askableWhere(),
      id: { in: ids },
      language,
      skillId: { in: [skillId, ...before] },
    }),
  );

  return askable === ids.length ? { name } : null;
}

/** Each of these skills open to anyone, with every question on it alone. One with none is here too. */
export async function readSkillQuestions(
  skillIds: string[],
): Promise<{ candidates: PracticeCandidate[]; id: string; name: string }[]> {
  const skills =
    skillIds.length === 0
      ? []
      : await db.query.skills.findMany({
          columns: { id: true, language: true, name: true },
          where: { id: { in: [...skillIds] }, visibility: "public" },
        });

  const items =
    skills.length === 0
      ? []
      : await db.query.items.findMany({
          columns: {
            difficulty: true,
            format: true,
            id: true,
            language: true,
            skillId: true,
            stage: true,
          },
          orderBy: { id: "asc" },
          where: { ...askableWhere(), setId: { isNull: true }, skillId: { in: skillIds } },
        });

  return skills.map(({ id, language, name }) => ({
    candidates: items.filter((item) => item.skillId === id && item.language === language),
    id,
    name,
  }));
}

/** A skill of everyone's, as its questions are written from. */
export function readTestSkill(skillId: string) {
  return db.query.skills
    .findFirst({
      columns: { description: true, id: true, language: true, name: true },
      where: {
        id: skillId,
        organizationId: { isNull: true },
        ownerId: { isNull: true },
        visibility: "public",
      },
    })
    .then((row) => row ?? null);
}

/** A question as the bank has it now, whatever happened to the copies of it. Null for one that's gone. */
export async function readBankQuestion(itemId: string): Promise<ParsedItemContent | null> {
  const row = await db.query.items.findFirst({ where: { id: itemId } });
  return row ? parseItemContent(row) : null;
}

/** What a test can ask on paper, on a screen and with cards alike: one right choice, or a number to write. */
const TEST_FORMATS = ["multipleChoice", "numeric", "trueFalse"] as const;
/** The newest of each kind on a skill, and more than any test asks of one. */
const MOST_OF_A_KIND = 40;

const FORMAT_NAMES = {
  multiple_choice: "multipleChoice",
  numeric: "numeric",
  true_false: "trueFalse",
} as const;

const candidateSchema = z.object({
  difficulty: z.number().nullable(),
  /** How its number is written, for one that asks for a number. */
  entry: z.unknown(),
  format: z
    .enum(["multiple_choice", "numeric", "true_false"])
    .transform((name) => FORMAT_NAMES[name]),
  id: z.string(),
  /** How many choices. Null for one with none to pick. */
  options: z.number().nullable(),
  skillId: z.string(),
  stage: z.enum(ContentStage).nullable(),
});

/** What picking a test needs to know of a question: everything but its words. */
export type BankCandidate = z.output<typeof candidateSchema>;

type TestBank = {
  /** An official exam whose own questions may be asked too. */
  examBlueprintId: string | null;
  skillIds: readonly string[];
  stages: readonly (ContentStage | null)[];
};

/** Every question these skills could have in a test for these ages. */
export async function readTestCandidates({
  examBlueprintId,
  skillIds,
  stages,
}: TestBank): Promise<BankCandidate[]> {
  const found = await db.query.items.findMany({
    columns: { id: true },
    where: {
      ...askableWhere(stages, examBlueprintId),
      format: { in: [...TEST_FORMATS] },
      setId: { isNull: true },
      skillId: { in: [...skillIds] },
    },
  });

  // A question's words are nearly all of its row, and picking reads none of them. One with two right answers
  // stays out: two marks on one row of a sheet would be a doubt.
  const rows = (
    await db.execute<{ id: string }>(sql`
    SELECT id, skill_id AS "skillId", difficulty, format::text, stage::text, options, entry
    FROM (
      SELECT *, row_number() OVER (
        PARTITION BY skill_id, format, options, stage ORDER BY id DESC) AS nth
      FROM (
        SELECT id, skill_id, difficulty, format, stage, content->'entry' AS entry,
          CASE WHEN jsonb_typeof(content->'options') = 'array'
            THEN jsonb_array_length(content->'options') END AS options
        FROM items
        WHERE id = ANY(${sql.param(found.map(({ id }) => id))}::uuid[])
          AND COALESCE(content->'select', '1'::jsonb) = '1'::jsonb
      ) AS kinds
    ) AS ranked
    WHERE nth <= ${MOST_OF_A_KIND} ORDER BY id`)
  ).rows;

  return z.array(candidateSchema).parse(rows);
}

/** How many questions a test could ask on each skill, by the readers they were written for. */
export async function countTestQuestions(
  skillIds: readonly string[],
): Promise<{ count: number; skillId: string; stage: ContentStage | null }[]> {
  if (skillIds.length === 0) {
    return [];
  }

  const { content, format, skillId, stage } = tables.items;
  const options = sql`jsonb_array_length(CASE WHEN jsonb_typeof(${content}->'options') = 'array' THEN ${content}->'options' END)`;

  const kinds = await db
    .select({ count: count(), skillId, stage })
    .from(tables.items)
    .where(
      and(
        matching.items({
          ...askableWhere(),
          format: { in: [...TEST_FORMATS] },
          setId: { isNull: true },
          skillId: { in: [...skillIds] },
        }),
        sql`COALESCE(${content}->'select', '1'::jsonb) = '1'::jsonb`,
      ),
    )
    .groupBy(skillId, stage, format, options);

  // As many as `readTestCandidates` would show of each kind.
  return kinds.map((kind) => ({ ...kind, count: Math.min(kind.count, MOST_OF_A_KIND) }));
}

/** The questions themselves, an exam's too, for a copy of their own. One that can't be asked anymore is left out. */
export function readBankQuestions(itemIds: readonly string[]) {
  const banks = EVERY_STAGE.map((stage) =>
    getBankFilter(lessonBank({ owner: LIBRARY_OWNER, stage })),
  );

  return db.query.items.findMany({
    ...ITEM_IMAGE_INCLUDE,
    where: {
      ...COPIED,
      AND: [{ OR: banks }, getPublicItemFilter()],
      format: { in: [...FORMATS] },
      id: { in: [...itemIds] },
    },
  });
}

/** Which of these skills have a question to practice with, for readers of these ages. */
export async function listSkillsToPractice({
  formats = FORMATS,
  skillIds,
  stages,
}: {
  /** Fewer than every kind, such as those a paper card can answer. */
  formats?: readonly (typeof FORMATS)[number][];
  skillIds: readonly string[];
  stages: readonly (ContentStage | null)[];
}): Promise<Set<string>> {
  const rows = await db
    .selectDistinct({ skillId: tables.items.skillId })
    .from(tables.items)
    .where(
      matching.items({
        ...askableWhere(stages),
        format: { in: [...formats] },
        skillId: { in: [...skillIds] },
      }),
    );

  return new Set(rows.map(({ skillId }) => skillId));
}
