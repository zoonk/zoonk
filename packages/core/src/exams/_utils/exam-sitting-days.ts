import { z } from "zod";

const mockSittingSchema = z.object({
  mock: z.object({ sections: z.array(z.object({ day: z.number().int().nullable() })) }).nullable(),
});

/** How many days the notice numbers its sitting across: its mock's last day, or one. */
export function countSittingDays(structure: unknown): number {
  const sections = mockSittingSchema.safeParse(structure).data?.mock?.sections ?? [];
  return Math.max(1, ...sections.map((section) => section.day ?? 1));
}
