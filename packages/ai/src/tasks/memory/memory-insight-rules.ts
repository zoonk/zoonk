import { z } from "zod";

const MEMORY_INSIGHT_KINDS = ["tip", "planChange"] as const;

export type MemoryInsightKindName = (typeof MEMORY_INSIGHT_KINDS)[number];

export const memoryInsightOutputSchema = z.object({
  kind: z.enum(["none", ...MEMORY_INSIGHT_KINDS]),
  lessonFocus: z.string().nullable(),
  message: z.string().nullable(),
  /** 1-based, from the input list. */
  skill: z.number().int().nullable(),
});

export type MemoryInsightOutput = z.infer<typeof memoryInsightOutputSchema>;

export type MemoryInsight =
  | { kind: "planChange"; message: string; skillIndex: number; lessonFocus: string }
  | { kind: "tip"; message: string };

type InsightContext = { kinds: readonly MemoryInsightKindName[]; skillCount: number };

function toPlanChange({
  lessonFocus,
  message,
  skill,
  skillCount,
}: MemoryInsightOutput & { message: string; skillCount: number }): MemoryInsight | null {
  const focus = lessonFocus?.trim();

  if (!focus || skill === null || skill < 1 || skill > skillCount) {
    return null;
  }

  return { kind: "planChange", lessonFocus: focus, message, skillIndex: skill - 1 };
}

/** Null when the insight can't be shown. */
export function toMemoryInsight({
  context,
  output,
}: {
  context: InsightContext;
  output: MemoryInsightOutput;
}): MemoryInsight | null {
  const message = output.message?.trim() ?? "";

  if (output.kind === "none" || !context.kinds.includes(output.kind)) {
    return null;
  }

  if (message.length === 0) {
    return null;
  }

  if (output.kind === "planChange") {
    return toPlanChange({ ...output, message, skillCount: context.skillCount });
  }

  return { kind: "tip", message };
}
