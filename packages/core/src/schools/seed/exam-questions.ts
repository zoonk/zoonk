import "server-only";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { db, tables } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { z } from "zod";
import { changeSharedLibrary } from "../access/shared-library";
import { seededId } from "./seeded-ids";

const FILE = resolve(import.meta.dirname, "../../../fixtures/school-units/saeb-9-math.json");
const CURRICULUM = "bncc-2018";
const HAND_WRITTEN = { model: "zoonk/hand-written", promptVersion: "seed-v2", runId: "seed-v2" };

/** Questions with four choices for the last year of middle school, each on one official code. */
const questionsSchema = z.array(
  z.strictObject({
    code: z.string(),
    question: z.string(),
    reason: z.string(),
    right: z.string(),
    skill: z.string(),
    wrong: z.array(z.string()).length(3),
  }),
);

const toId = (...parts: string[]) => seededId("exam-questions", ...parts);

/** The skill of everyone's library behind one official code. */
export const toExamSkillId = (code: string) => toId("skill", code);

/** Writes them into everyone's bank, tied to the curriculum, and gives back their ids in order. */
export async function writeExamQuestions(): Promise<string[]> {
  const rows = questionsSchema.parse(JSON.parse(await readFile(FILE, "utf8")));

  const provenance = { ...HAND_WRITTEN, generatedAt: new Date() };

  await db
    .insert(tables.skills)
    .values(
      rows.map(({ code, skill }) => ({
        ...provenance,
        description: skill,
        id: toExamSkillId(code),
        identityKey: toExamSkillId(code),
        language: "pt",
        level: "beginner" as const,
        name: skill,
        normalizedName: normalizeString(skill),
      })),
    )
    .onConflictDoNothing();

  await db
    .insert(tables.items)
    .values(
      rows.map(({ code, question, reason, right, wrong }, index) => ({
        ...provenance,
        content: {
          context: null,
          fixedOrder: false,
          image: null,
          // The right one isn't always the first.
          options: wrong
            .toSpliced(index % (wrong.length + 1), 0, right)
            .map((text) => ({ isCorrect: text === right, misconception: null, reason, text })),
          question,
          select: 1,
          visual: null,
        },
        difficulty: (index % 3) - 1,
        format: "multipleChoice" as const,
        id: toId("item", code),
        language: "pt",
        skillId: toExamSkillId(code),
        stage: "youngTeens" as const,
      })),
    )
    .onConflictDoNothing();

  await changeSharedLibrary(async (client) => {
    const items = await client.query.curriculumItems.findMany({
      columns: { code: true, id: true },
      where: { code: { in: rows.map(({ code }) => code) }, framework: { publisherId: CURRICULUM } },
    });

    if (items.length > 0) {
      await client
        .insert(tables.curriculumItemSkills)
        .values(
          items.map(({ code, id }) => ({
            itemId: id,
            linkedBy: "seed",
            share: 1,
            skillId: toExamSkillId(code ?? ""),
          })),
        )
        .onConflictDoNothing();
    }
  });

  return rows.map(({ code }) => toId("item", code));
}
