import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const brandKindSchema = z
  .enum(["company", "zoonk"])
  .meta({
    description:
      "`company` when the brand runs its own page, `zoonk` when Zoonk wrote courses about its products and the brand has no part in them",
    id: "BrandKind",
  });

export const brandSummarySchema = z
  .object({
    color: z.string().nullable().meta({ description: "The company's own color, as `#rrggbb`" }),
    domain: z
      .string()
      .nullable()
      .meta({
        description:
          "The website the company proved is its own, such as `acme.com`, unlike its name, which it writes itself. Null for a `zoonk` brand.",
      }),
    id: uuidSchema(),
    kind: brandKindSchema,
    line: z
      .string()
      .nullable()
      .meta({
        description:
          "What the company offers, in the language asked for. Null for a `zoonk` brand.",
      }),
    logo: z.string().nullable().meta({ description: "Null for a `zoonk` brand" }),
    name: z.string(),
    slug: z.string(),
  })
  .meta({ id: "BrandSummary" });

export type BrandSummary = z.infer<typeof brandSummarySchema>;

const brandNewsSchema = z
  .object({
    courseId: uuidSchema()
      .nullable()
      .meta({
        description:
          "The course that teaches it, which its row opens, or null for a release no course teaches yet: the row then opens the brand",
      }),
    courseSlug: z
      .string()
      .nullable()
      .meta({ description: "Its course's address, under the brand's `slug`" }),
    publishedAt: z.iso.datetime(),
    title: z.string(),
  })
  .meta({ id: "BrandNews" });

export type BrandNews = z.infer<typeof brandNewsSchema>;

export const brandProfileSchema = brandSummarySchema
  .extend({
    courses: z
      .array(z.object({ id: uuidSchema(), slug: z.string(), title: z.string() }))
      .meta({ description: "Courses about its products in the language asked for, newest first" }),
    example: z
      .string()
      .nullable()
      .meta({
        description:
          'The rest of a sentence that starts with "I want to": something its customers get done',
      }),
    problems: z
      .array(z.object({ id: uuidSchema(), title: z.string() }))
      .meta({
        description:
          "What the company's page suggests. Its `id` is the `problemId` POST /brands/{brandSlug}/requests takes",
      }),
    products: z.array(z.object({ id: uuidSchema(), name: z.string() })),
    question: z
      .string()
      .nullable()
      .meta({
        description:
          "The question the company's page opens with. Null for a `zoonk` brand, and when the page isn't in the language asked for",
      }),
    url: z
      .string()
      .nullable()
      .meta({ description: "The company's own page, or null for a `zoonk` brand" }),
  })
  .meta({ id: "BrandProfile" });

export type BrandProfile = z.infer<typeof brandProfileSchema>;

const productNamesSchema = z
  .array(z.string())
  .meta({
    description: "What it makes, so a search on this list finds it by a product's name too",
  });

export const followedBrandSchema = brandSummarySchema
  .extend({
    isNew: z
      .boolean()
      .meta({
        description:
          "`news` came out after the person followed the brand, and they haven't opened it",
      }),
    news: brandNewsSchema.nullable().meta({ description: "The brand's newest course or release" }),
    productNames: productNamesSchema,
  })
  .meta({ id: "FollowedBrand" });

export type FollowedBrand = z.infer<typeof followedBrandSchema>;

export const followableBrandSchema = brandSummarySchema
  .extend({
    needsAgreement: z
      .boolean()
      .meta({
        description:
          "Following it shares the person's name and email with the company, which they haven't accepted yet. Following then needs `agreed`",
      }),
    productNames: productNamesSchema,
  })
  .meta({ id: "FollowableBrand" });

export type FollowableBrand = z.infer<typeof followableBrandSchema>;

export const followBrandInputSchema = z
  .object({
    agreed: z
      .boolean()
      .optional()
      .meta({ description: "The person accepted that the company sees their name and email" }),
  })
  .strict()
  .meta({ id: "FollowBrandInput" });

export const sharedCompanySchema = brandSummarySchema
  .pick({ color: true, id: true, name: true })
  .extend({ logo: z.string().nullable() })
  .meta({ description: "A company the person shares their details with", id: "SharedCompany" });

export type SharedCompany = z.infer<typeof sharedCompanySchema>;
