import "server-only";
import { ContentStage, type Item, prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { LIBRARY_OWNER } from "../_utils/content-organization";
import { type ParsedItemContent, parseItemContent } from "./item-content";
import { getItemAudienceFilter, getPublicItemFilter } from "./item-field";
import { ITEM_IMAGE_INCLUDE } from "./item-image";
import { getBankFilter, lessonBank } from "./question-bank";

/** Code grades each of these alone, so practice never waits for a person. */
const FORMATS = ["matchPairs", "multipleChoice", "numeric", "order", "trueFalse"] as const;
const MOST_CANDIDATES = 80;

/** Null is zoonk.com's own, for teens and adults. */
const EVERY_STAGE = [null, ...Object.values(ContentStage)];

/** A question that's gone isn't copied, and one of a set would lose the text it shares. */
const COPIED = { field: null, retiredAt: null, setId: null };

/** Checked questions of Zoonk's own library, written for these ages, open to anyone and in use. */
function askableWhere(
  stages: readonly (ContentStage | null)[] = EVERY_STAGE,
  examBlueprintId: string | null = null,
) {
  const byStage = stages.map((stage) =>
    getItemAudienceFilter({
      bank: lessonBank({ owner: LIBRARY_OWNER, stage }),
      examBlueprintId,
      // A mock's own questions are the ones with the exam's shape.
      includeMockReserve: examBlueprintId !== null,
    }),
  );

  return { AND: [{ OR: byStage }, getPublicItemFilter()], format: { in: [...FORMATS] } };
}

export type PracticeCandidate = Pick<Item, "difficulty" | "format" | "id" | "skillId" | "stage">;

/** A skill with every question that could be asked on it or on what's learned right before it. */
export async function readPracticeSkill(
  skillId: string,
): Promise<{ candidates: PracticeCandidate[]; name: string } | null> {
  const skill = await prisma.skill.findUnique({
    select: { language: true, name: true, prerequisites: { select: { prerequisiteId: true } } },
    where: { id: skillId, visibility: "public" },
  });

  if (!skill) {
    return null;
  }

  const before = skill.prerequisites.map(({ prerequisiteId }) => prerequisiteId);

  const candidates = await prisma.item.findMany({
    orderBy: { id: "asc" },
    select: { difficulty: true, format: true, id: true, skillId: true, stage: true },
    take: MOST_CANDIDATES,
    where: { ...askableWhere(), language: skill.language, skillId: { in: [skillId, ...before] } },
  });

  return { candidates, name: skill.name };
}

/** A skill open to anyone, as its test questions are written from. */
export function readTestSkill(skillId: string) {
  return prisma.skill.findUnique({
    select: { description: true, id: true, language: true, name: true },
    where: { id: skillId, visibility: "public" },
  });
}

/** A question as the bank has it now, whatever happened to the copies of it. Null for one that's gone. */
export async function readBankQuestion(itemId: string): Promise<ParsedItemContent | null> {
  const row = await prisma.item.findUnique({ where: { id: itemId } });
  return row && parseItemContent(row);
}

/** What a test can ask on paper, on a screen and with cards alike: one right choice, or a number to write. */
const TEST_FORMATS = ["multipleChoice", "numeric", "trueFalse"] as const;
const MOST_IN_A_TEST = 400;
/** An exam asks about a whole subject. */
const MOST_IN_AN_EXAM = 1200;

export type BankCandidate = PracticeCandidate & { content: unknown };

/** Every question these skills could have in a test for these ages, with an official exam's own when it's one. */
export async function readTestCandidates({
  examBlueprintId = null,
  isExam = examBlueprintId !== null,
  skillIds,
  stages,
}: {
  examBlueprintId?: string | null;
  isExam?: boolean;
  skillIds: readonly string[];
  stages: readonly (ContentStage | null)[];
}): Promise<BankCandidate[]> {
  const rows = await prisma.item.findMany({
    orderBy: { id: "asc" },
    select: { content: true, difficulty: true, format: true, id: true, skillId: true, stage: true },
    take: isExam ? MOST_IN_AN_EXAM : MOST_IN_A_TEST,
    where: {
      ...askableWhere(stages, examBlueprintId),
      format: { in: [...TEST_FORMATS] },
      setId: null,
      skillId: { in: [...skillIds] },
    },
  });

  return rows.filter(({ content }) => hasOneRight(content));
}

/** Most choices ask for one. Two marks on one row of a sheet would be a doubt, not an answer. */
function hasOneRight(content: unknown): boolean {
  return !isJsonObject(content) || !("select" in content) || content.select === 1;
}

/** The questions themselves, an exam's too, for a copy of their own. One that can't be asked anymore is left out. */
export function readBankQuestions(itemIds: readonly string[]) {
  const banks = EVERY_STAGE.map((stage) =>
    getBankFilter(lessonBank({ owner: LIBRARY_OWNER, stage })),
  );

  return prisma.item.findMany({
    include: ITEM_IMAGE_INCLUDE,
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
  const rows = await prisma.item.findMany({
    distinct: ["skillId"],
    select: { skillId: true },
    where: {
      ...askableWhere(stages),
      format: { in: [...formats] },
      skillId: { in: [...skillIds] },
    },
  });

  return new Set(rows.map(({ skillId }) => skillId));
}
