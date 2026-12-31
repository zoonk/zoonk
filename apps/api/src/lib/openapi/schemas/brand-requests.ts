import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const MAX_LANGUAGE_LENGTH = 10;
const MAX_REQUEST_WORDS = 2000;
const MAX_TIME_ZONE_LENGTH = 200;

/** What apps built from v2.16.0 send from a company's page. */
export const brandRequestInputSchema = z
  .object({
    language: z
      .string()
      .min(1)
      .max(MAX_LANGUAGE_LENGTH)
      .meta({ description: "The person's app language" }),
    replacing: uuidSchema()
      .optional()
      .meta({ description: "Changes nothing: the request these words correct" }),
    sourceIds: z
      .array(uuidSchema())
      .optional()
      .meta({ description: "Never read: the files sent beside the words" }),
    timeZone: z
      .string()
      .max(MAX_TIME_ZONE_LENGTH)
      .optional()
      .meta({ description: "Changes nothing" }),
    words: z
      .string()
      .trim()
      .max(MAX_REQUEST_WORDS)
      .optional()
      .meta({ description: "What the person wrote. The company never gets it" }),
  })
  .meta({ id: "BrandRequestInput" });

/** What they read of it: a request nothing the company offers answers. */
export const brandRequestSchema = z
  .object({
    answer: z
      .object({ lessons: z.array(z.string()), title: z.string() })
      .nullable()
      .meta({ description: "Always null" }),
    company: z
      .object({
        color: z.string().nullable(),
        domain: z
          .string()
          .nullable()
          .meta({ description: "The website the company proved is its own, such as `acme.com`" }),
        logo: z.string().nullable(),
        name: z.string(),
        slug: z.string(),
      })
      .meta({ description: "The company whose page it was written on" }),
    fileLine: z.string().nullable().meta({ description: "Always null" }),
    files: z
      .array(z.object({ id: uuidSchema(), kind: z.enum(["document", "photo", "table"]) }))
      .meta({ description: "Always empty" }),
    generationId: z.string().nullable().meta({ description: "Always null" }),
    goalId: uuidSchema().nullable().meta({ description: "Always null" }),
    id: uuidSchema(),
    language: z.string().meta({ description: "The language it was sent in" }),
    need: z.string().nullable().meta({ description: "Always null" }),
    products: z
      .array(
        z.object({
          id: uuidSchema(),
          imageUrl: z.string().nullable(),
          line: z.string(),
          name: z.string(),
        }),
      )
      .meta({ description: "Always empty" }),
    status: z.literal("beyond").meta({ description: "Always `beyond`" }),
    words: z.string().meta({ description: "What the person wrote" }),
  })
  .meta({ id: "BrandRequest" });

export type BrandRequest = z.infer<typeof brandRequestSchema>;
