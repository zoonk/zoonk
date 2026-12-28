import {
  OpeningEmployment,
  OpeningPayPeriod,
  OpeningSection,
  OpeningWorkMode,
} from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const placeSchema = z
  .string()
  .nullable()
  .meta({
    description:
      "Where the job is, or where a remote one takes people from, as the company writes it",
  });

const openingIdentitySchema = z.object({
  id: uuidSchema(),
  slug: z.string(),
  team: z.string().nullable(),
  title: z.string().meta({ description: "The job's title, as the company writes it" }),
});

const openingPlaceSchema = z
  .object({
    applyUrl: z.string().meta({ description: "The company's own page to apply on" }),
    place: placeSchema,
    slug: z.string().meta({ description: "The job in this place, which a plan is started for" }),
  })
  .meta({ id: "BrandOpeningPlace" });

export type BrandOpeningPlace = z.infer<typeof openingPlaceSchema>;

const placesSchema = z
  .array(openingPlaceSchema)
  .meta({
    description:
      "Every place the company takes applications for this same job in, each a job of its own. One entry when there's only this one",
  });

export const brandOpeningSummarySchema = openingIdentitySchema
  .extend({
    place: z
      .string()
      .nullable()
      .meta({ deprecated: true, description: "The places in one line. Read `places`" }),
    places: placesSchema,
    productIds: z
      .array(uuidSchema())
      .meta({ description: "The company's products it works on, or empty when it names none" }),
  })
  .meta({ description: "One job, however many places it's in", id: "BrandOpeningSummary" });

export type BrandOpeningSummary = z.infer<typeof brandOpeningSummarySchema>;

const openingLineSchema = z
  .object({
    id: uuidSchema(),
    isListItem: z
      .boolean()
      .meta({
        description:
          "In `about` and `company`: one of a list, such as a team's tools, rather than a paragraph. Always true in the other sections",
      }),
    lessons: z
      .int()
      .meta({
        description:
          "How many of the job's lessons teach it. 0 for what no lesson can give, such as years of experience, and until the job's lessons are written",
      }),
    text: z.string(),
  })
  .meta({ id: "BrandOpeningLine" });

export type BrandOpeningLine = z.infer<typeof openingLineSchema>;

const openingSectionSchema = z
  .object({
    kind: z
      .enum(OpeningSection)
      .meta({
        description:
          "about: this job in short. does: the work. asks: what someone has to bring. plus: what helps and isn't required. offers: what the company gives. steps: how it hires, in order. company: what the company says of itself",
      }),
    lines: z.array(openingLineSchema),
  })
  .meta({ id: "BrandOpeningSection" });

export type BrandOpeningSection = z.infer<typeof openingSectionSchema>;

const openingPaySchema = z
  .object({
    currency: z.string().nullable().meta({ description: "ISO 4217, such as `EUR`" }),
    max: z.number().nullable(),
    min: z.number().nullable(),
    period: z
      .enum(OpeningPayPeriod)
      .nullable()
      .meta({ description: "What `min` and `max` are for" }),
    words: z
      .string()
      .nullable()
      .meta({
        description: "How the company words it, in `writtenIn`, or null when it gives numbers only",
      }),
  })
  .meta({
    description: "`min` and `max` are both set or both null, equal for one amount",
    id: "BrandOpeningPay",
  });

export type BrandOpeningPay = z.infer<typeof openingPaySchema>;

export const brandOpeningSchema = openingIdentitySchema
  .extend({
    applyUrl: z.string().meta({ description: "The company's own page to apply on" }),
    asks: z
      .array(z.string())
      .meta({ deprecated: true, description: "The words of the `asks` section's lines" }),
    closesOn: z.iso.date().nullable().meta({ description: "The last day to apply" }),
    employment: z.enum(OpeningEmployment).nullable(),
    isOpen: z
      .boolean()
      .meta({ description: "False once the company closed it. Plans people started from it stay" }),
    isPaidByCompany: z
      .boolean()
      .meta({
        description:
          "The company pays for everyone who prepares for its jobs. Otherwise it takes the person's own Plus",
      }),
    isSharedWithCompany: z
      .boolean()
      .meta({
        description:
          "The company sees who prepares for it, which takes its subscription. Say so where someone decides to prepare",
      }),
    language: z
      .string()
      .nullable()
      .meta({
        description:
          "The language `sections` are in: the one asked for when they're translated into it, else `writtenIn`. Null while there are none",
      }),
    pay: openingPaySchema.nullable(),
    place: placeSchema,
    places: placesSchema,
    postedOn: z.iso.date().nullable().meta({ description: "The day the company published it" }),
    sections: z
      .array(openingSectionSchema)
      .meta({
        description:
          "What the company's posting says, line by line, in the order to read it. A section the posting doesn't have is left out, and all of them are until it's been read",
      }),
    workMode: z.enum(OpeningWorkMode).nullable(),
    writtenIn: z
      .string()
      .nullable()
      .meta({ description: "The language the company wrote it in, or null when unknown" }),
  })
  .meta({ id: "BrandOpening" });

export type BrandOpeningView = z.infer<typeof brandOpeningSchema>;

export const knownOpeningLinesSchema = z
  .object({
    lineIds: z
      .array(uuidSchema())
      .meta({
        description:
          "Which of the job's `asks` and `plus` lines the person already learned, in any of their plans",
      }),
  })
  .meta({ id: "KnownOpeningLines" });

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
