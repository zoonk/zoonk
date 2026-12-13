import { z } from "zod";

export const memoryInsightOutputSchema = z.object({
  kind: z.enum(["none", "tip"]),
  message: z.string().nullable(),
});

export type MemoryInsightOutput = z.infer<typeof memoryInsightOutputSchema>;

export type MemoryInsight = { kind: "tip"; message: string };

/** Null when the insight can't be shown. */
export function toMemoryInsight(output: MemoryInsightOutput): MemoryInsight | null {
  const message = output.message?.trim() ?? "";

  return output.kind === "tip" && message.length > 0 ? { kind: "tip", message } : null;
}
