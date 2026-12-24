import { z } from "zod";

const foundProductSchema = z.object({
  customersKnow: z.string().nullable(),
  /** Names it in a request to add it, for as long as these findings wait. */
  key: z.string(),
  /** What it is in one sentence, in each language the company's page is written in. */
  lines: z.record(z.string(), z.string()),
  name: z.string(),
  /** The page of the website that says the company offers it. */
  sourceId: z.string(),
  website: z.string(),
});

/** `BrandDocument.findings`: what reading a website found that the company's page doesn't have yet. */
export const websiteFindingsSchema = z.object({
  products: z.array(foundProductSchema),
  /** Changes with every reading, so a choice made on an older one is never taken for a newer one. */
  revision: z.string(),
});

export type FoundProduct = z.infer<typeof foundProductSchema>;
export type WebsiteFindings = z.infer<typeof websiteFindingsSchema>;

export function readFindings(stored: unknown): WebsiteFindings | null {
  return websiteFindingsSchema.safeParse(stored).data ?? null;
}
