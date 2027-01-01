import "server-only";
import { generateItems } from "@zoonk/ai/tasks/items/generate-items";
import { type GeneratedItem } from "@zoonk/ai/tasks/items/item-schemas";
import { type ContentStage, db, foundRow } from "@zoonk/db";
import { LIBRARY_OWNER } from "../_utils/content-organization";
import { type LibraryProvenance } from "../_utils/library-rows";
import { type ContentAnalytics } from "../generation/content-analytics";
import { type KeyCheckedItem, checkItemKeys } from "./check-item-keys";
import { storePlainItems } from "./create-items";
import { ITEM_WRITING_SKILL_SELECT } from "./item-writing-skill";
import { lessonBank } from "./question-bank";
import { loadUsedSituations } from "./used-situations";

/** A blind solve drops one now and then, and a teacher asked for a number. */
const SPARE = 2;

export type QuestionsToWrite = {
  analytics: ContentAnalytics;
  count: number;
  skillId: string;
  stage: ContentStage | null;
};

export type WrittenQuestions = {
  items: GeneratedItem[];
  language: string;
  provenance: LibraryProvenance;
};

/** Internal workflow bridge: one model call. Questions on a skill for readers of an age, none of them there yet. */
export async function writeSchoolQuestions({
  analytics,
  count,
  skillId,
  stage,
}: QuestionsToWrite): Promise<WrittenQuestions> {
  const [skill, used] = await Promise.all([
    db.query.skills
      .findFirst({ ...ITEM_WRITING_SKILL_SELECT, where: { id: skillId, visibility: "public" } })
      .then(foundRow),
    loadUsedSituations({ bank: lessonBank({ owner: LIBRARY_OWNER, stage }), skillIds: [skillId] }),
  ]);

  const { data, provenance } = await generateItems({
    analytics: { ...analytics, contentScope: "shared" },
    count: count + SPARE,
    country: skill.country,
    format: "multipleChoice",
    language: skill.language,
    level: skill.level ?? "beginner",
    skill: { description: skill.description, name: skill.name },
    stage,
    targetLanguage: skill.targetLanguage,
    textOnly: true,
    usedSituations: used.get(skillId),
  });

  const { generatedAt, model, promptVersion, runId } = provenance;

  return {
    items: data.items,
    language: skill.language,
    provenance: { generatedAt, model, promptVersion, runId },
  };
}

/** Internal workflow bridge: one model call, which solves them without their keys. */
export async function checkSchoolQuestions({
  analytics,
  written: { items, language },
}: {
  analytics: ContentAnalytics;
  written: WrittenQuestions;
}): Promise<KeyCheckedItem[]> {
  const { kept } = await checkItemKeys({
    analytics: { ...analytics, contentScope: "shared" },
    items,
    language,
  });

  return kept.map(({ item }) => item);
}

const LEVELS = ["easy", "medium", "hard"] as const;

/** One of each level before a second of any, so what's left out never leaves only easy ones. */
export function pickLevels<Question extends { difficulty: (typeof LEVELS)[number] }>(
  questions: readonly Question[],
  count: number,
): Question[] {
  const levels = LEVELS.map((level) => questions.filter(({ difficulty }) => difficulty === level));
  const inTurns = questions.flatMap((_, turn) => levels.flatMap((level) => level[turn] ?? []));
  const picked = new Set(inTurns.slice(0, count));
  return levels.flat().filter((question) => picked.has(question));
}

/** Internal workflow bridge: puts them in everyone's bank, and says how many went in. Saving twice saves once. */
export async function storeSchoolQuestions({
  count,
  items,
  skillId,
  stage,
  written: { language, provenance },
}: Omit<QuestionsToWrite, "analytics"> & {
  items: readonly KeyCheckedItem[];
  written: WrittenQuestions;
}): Promise<number> {
  const { created } = await storePlainItems({
    format: "multipleChoice",
    items: pickLevels(items, count),
    language,
    provenance,
    skillId,
    stage,
  });

  return created.length;
}
