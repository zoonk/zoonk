import { z } from "zod";
import { readBlock, readJson } from "./answer-blocks";

const plannedCaseSchema = z.object({
  ends: z.string(),
  surprise: z.boolean().optional(),
  what: z.string(),
  why: z.string(),
});

const stateSchema = z.record(z.string(), z.unknown());

const plannedTrySchema = z.object({ get: z.string(), right: z.union([z.string(), stateSchema]) });

/** What a drawing teaches, as whoever drew it decided, for whoever fixes it and writes its words. */
export const drawingPlanSchema = z.object({
  cases: z.array(plannedCaseSchema).min(2),
  difference: z.string(),
  facts: z.array(z.string()),
  idea: z.string(),
  names: z.array(z.string()),
  tries: z.array(plannedTrySchema).default([]),
});

export type DrawingPlan = z.infer<typeof drawingPlanSchema>;
export type DrawingDraft = { plan: DrawingPlan; program: string };

/** Null when the answer lacks its plan or its program, which only another answer fixes. */
export function readDraft(text: string): DrawingDraft | null {
  const plan = drawingPlanSchema.safeParse(readJson(text));
  const program = readBlock(text, "tsx");

  return plan.success && program ? { plan: plan.data, program: program.trim() } : null;
}

/** The draft as its own answer, for the call that repairs it. */
export function writeDraft({ plan, program }: DrawingDraft): string {
  return `\`\`\`json\n${JSON.stringify(plan)}\n\`\`\`\n\n\`\`\`tsx\n${program}\n\`\`\``;
}
