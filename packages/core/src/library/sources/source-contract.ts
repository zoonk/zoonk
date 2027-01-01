import { z } from "zod";
import { SOURCE_READ_STATUSES } from "./source-read-status";

export const PAGE_BREAK = "\f";

/** Moves on when a change to how pages are read changes their text, not what the page says. */
export const SOURCE_READ_VERSION = 3;

export const DATA_OFFICE_TYPES = {
  "application/csv": "csv",
  "application/vnd.oasis.opendocument.spreadsheet": "ods",
  "application/vnd.oasis.opendocument.text": "odt",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "text/csv": "csv",
  "text/tab-separated-values": "csv",
} as const;

export function isJsonDocumentType(type: string): boolean {
  return type === "application/json" || type === "text/json" || type.endsWith("+json");
}

export const sourceReadStatusSchema = z
  .enum(SOURCE_READ_STATUSES)
  .meta({
    description:
      "Whether the source is still being read, has readable text, or has no readable text",
    id: "SourceReadStatus",
  });

export type SourceReadStatus = z.infer<typeof sourceReadStatusSchema>;

export const reusePolicySchema = z.object({
  basis: z.string(),
  honorTakedowns: z.boolean(),
  pastQuestions: z.enum(["allowedWithCitation", "notAllowed", "unknown"]),
  termsUrl: z.string().nullable(),
});

export type ReusePolicy = z.infer<typeof reusePolicySchema>;

/** `software` is only read: rows from before products keep it, and product research writes `product`. */
const SOURCE_TOPICS = [
  "data",
  "dataArtifact",
  "exam",
  "guideline",
  "product",
  "regulation",
  "software",
  "syllabus",
] as const;

export type SourceTopic = (typeof SOURCE_TOPICS)[number];

/** Syllabi are reused for a year, and an exam's notice is checked with its blueprint. */
export function hasOwnFreshnessChecks(topic: SourceTopic): boolean {
  return (
    topic === "data" ||
    topic === "dataArtifact" ||
    topic === "guideline" ||
    topic === "regulation" ||
    topic === "software"
  );
}

export const sourceStructureSchema = z.object({
  /**
   * A guideline's edition when its title doesn't name it, as research read it in this text. Kept out
   * of the title because a publisher can revise a guideline at the same address, and a reading of
   * new text drops it.
   */
  edition: z.string().optional(),
  images: z.number().int().nonnegative(),
  /** The pages of a company's site under this one, in the order it lists them. */
  links: z.array(z.string()).optional(),
  mixedPdf: z.literal(true).optional(),
  pages: z.number().int().nonnegative().nullable(),
  topic: z.enum(SOURCE_TOPICS).nullable(),
  visualPages: z.array(z.int().nonnegative()).optional(),
});

export type SourceStructure = z.infer<typeof sourceStructureSchema>;

/** The title a writer, tutor or learner reads, with the edition of the text stored under it. */
export function toSourceTitle(source: { structure: unknown; title: string }): string {
  const edition = sourceStructureSchema.safeParse(source.structure).data?.edition;
  return edition ? `${source.title} (${edition})` : source.title;
}
