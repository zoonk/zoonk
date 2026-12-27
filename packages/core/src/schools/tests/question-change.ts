import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { readTestSkill } from "../../library/items/practice-bank";
import { copyBankQuestions } from "../work/practice-questions";
import { ownQuestionSchema } from "./own-question";
import { minutesSchema } from "./test-asks";

/** What a test asks and for how long, one change at a time, whether one class takes it or many. */
export const QUESTION_CHANGES = [
  z.strictObject({ itemId: uuidSchema(), kind: z.literal("add") }),
  z.strictObject({ itemId: uuidSchema(), kind: z.literal("swap"), questionId: uuidSchema() }),
  z.strictObject({ kind: z.literal("drop"), questionId: uuidSchema() }),
  z.strictObject({
    kind: z.literal("own"),
    question: ownQuestionSchema,
    /** What it asks for, so its answers say what each student knows. */
    skillId: uuidSchema().nullable(),
  }),
  z.strictObject({ kind: z.literal("minutes"), minutes: minutesSchema }),
] as const;

/** What a change needs from the library, read before the test is held. */
export async function loadQuestionChange(
  change: { itemId: string; kind: "add" | "swap" } | { kind: string; skillId?: string | null },
) {
  return {
    copied: "itemId" in change ? await copyBankQuestions([change.itemId]) : [],
    skill: "skillId" in change && change.skillId ? await readTestSkill(change.skillId) : null,
  };
}

export type LoadedQuestion = Awaited<ReturnType<typeof loadQuestionChange>>;
