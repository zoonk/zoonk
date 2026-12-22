import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

export const brandOpeningSummarySchema = z
  .object({
    id: uuidSchema(),
    place: z
      .string()
      .nullable()
      .meta({
        description:
          "Where the job is, or where a remote one takes people from, as the company writes it",
      }),
    slug: z.string(),
    team: z.string().nullable(),
    title: z.string().meta({ description: "The job's title, as the company writes it" }),
  })
  .meta({ id: "BrandOpeningSummary" });

export type BrandOpeningSummary = z.infer<typeof brandOpeningSummarySchema>;

export const brandOpeningSchema = brandOpeningSummarySchema
  .extend({
    applyUrl: z.string().meta({ description: "The company's own page to apply on" }),
    asks: z
      .array(z.string())
      .meta({
        description:
          "What the posting asks for, in the language asked for, or empty until it's been read in it",
      }),
    isOpen: z
      .boolean()
      .meta({ description: "False once the company closed it. Plans people started from it stay" }),
    isPaidByCompany: z
      .boolean()
      .meta({
        description:
          "The company pays for everyone who prepares for its jobs. Otherwise it takes the person's own Plus",
      }),
  })
  .meta({ id: "BrandOpening" });

export type BrandOpeningView = z.infer<typeof brandOpeningSchema>;

/** The open job someone named in their own words, with the company it's at. */
export const namedOpeningSchema = z
  .object({
    company: z.object({
      color: z.string().nullable(),
      domain: z
        .string()
        .meta({
          description:
            "The website the company proved is its own, unlike its name, which it writes itself",
        }),
      logo: z.string().nullable(),
      name: z.string(),
      slug: z.string(),
    }),
    opening: brandOpeningSchema,
  })
  .meta({ id: "NamedOpening" });

export type NamedOpening = z.infer<typeof namedOpeningSchema>;
