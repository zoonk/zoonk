import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { brandCourseProductSchema, companyCourseSchema } from "../lessons/company-course";

export const brandSummarySchema = z
  .object({
    color: z.string().nullable().meta({ description: "The company's own color, as `#rrggbb`" }),
    domain: z
      .string()
      .nullable()
      .meta({
        description:
          "Its website's domain, such as `acme.com`. The company proved it's its own when `isClaimed`, unlike its name, which it writes itself",
      }),
    id: uuidSchema(),
    isClaimed: z.boolean().meta({ description: "Whether the company runs its page" }),
    isVerified: z
      .boolean()
      .meta({
        description: "The company runs its page, proved its website is its own, and subscribes",
      }),
    line: z
      .string()
      .nullable()
      .meta({ description: "What the company offers, in the language asked for" }),
    logo: z.string().nullable().meta({ description: "Null when no logo is available" }),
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
          "The course that teaches it, which its row opens, or null for a job, for a lesson of the brand's own, and for a release no course teaches yet, whose row opens the brand",
      }),
    courseSlug: z
      .string()
      .nullable()
      .meta({ description: "Its course's address, under the brand's `slug`" }),
    lessonSlug: z
      .string()
      .nullable()
      .meta({
        description:
          "The address of the lesson it's about, one the brand made about its product, at `/lessons/{lessonSlug}` under the brand's `slug`. Null when it isn't one",
      }),
    openingSlug: z
      .string()
      .nullable()
      .meta({
        description:
          "The address of the job it's about, under the brand's `slug`, or null when it isn't a job",
      }),
    publishedAt: z.iso.datetime(),
    title: z.string(),
  })
  .meta({ id: "BrandNews" });

export type BrandNews = z.infer<typeof brandNewsSchema>;

export const brandCourseSchema = z
  .object({
    id: uuidSchema(),
    imageUrl: z.string().nullable().meta({ description: "Null while its picture is being drawn" }),
    lessonCount: z
      .number()
      .int()
      .nullable()
      .meta({ description: "Null while its lessons aren't all listed yet" }),
    line: z.string().meta({ description: "The first useful thing it teaches" }),
    product: brandCourseProductSchema,
    slug: z
      .string()
      .meta({ description: "Its address in the catalog, at `/c/{slug}` under the brand" }),
    title: z.string(),
    topicId: uuidSchema()
      .nullable()
      .meta({ description: "The one of the brand's `topics` it's in, or null for none" }),
  })
  .meta({ description: "Zoonk's own course about a brand's product", id: "BrandCourse" });

export type BrandCourse = z.infer<typeof brandCourseSchema>;

const brandTopicSchema = z
  .object({
    id: uuidSchema(),
    name: z
      .string()
      .meta({ description: "What a customer wants to do, in one or two words, such as “Exams”" }),
  })
  .meta({ id: "BrandTopic" });

export type BrandTopic = z.infer<typeof brandTopicSchema>;

const brandProductSummarySchema = z
  .object({
    id: uuidSchema(),
    imageUrl: z.string().nullable(),
    line: z
      .string()
      .nullable()
      .meta({ description: "What it is, in the language asked for, or null until it's written" }),
    name: z.string(),
    slug: z.string(),
  })
  .meta({ id: "BrandProductSummary" });

export type BrandProductSummary = z.infer<typeof brandProductSummarySchema>;

export const brandProfileSchema = brandSummarySchema
  .extend({
    allCourses: z
      .array(brandCourseSchema)
      .meta({
        description:
          "Zoonk's own courses about its products, in the language asked for, newest first. What the company teaches is in `companyCourses`",
      }),
    companyCourses: z
      .array(companyCourseSchema)
      .meta({
        description:
          "What the company teaches about its products, in the page's order: product by product, why it's worth it before how to use it",
      }),
    hasJobs: z.boolean().meta({ description: "The company takes applications for a job now" }),
    links: z
      .array(z.string())
      .meta({
        description: "Its pages on social networks, one per network, in the order it chose",
      }),
    products: z.array(brandProductSummarySchema).meta({ description: "In the page's order" }),
    topics: z
      .array(brandTopicSchema)
      .meta({
        description:
          "What `companyCourses` and `allCourses` are grouped by, in the page's order. Only those with something in them",
      }),
    url: z
      .string()
      .nullable()
      .meta({ description: "The company's own page, or null for a brand nobody claimed" }),
  })
  .meta({ id: "BrandProfile" });

export type BrandProfile = z.infer<typeof brandProfileSchema>;

const productUpdateSchema = z
  .object({
    courseId: uuidSchema()
      .nullable()
      .meta({ description: "The course at `courseSlug`, for GET /courses/{courseId}" }),
    courseSlug: z
      .string()
      .nullable()
      .meta({
        description:
          "Zoonk's own course that teaches it, at `/c/{courseSlug}` under the brand, or null for none",
      }),
    id: uuidSchema(),
    isMonthOnly: z
      .boolean()
      .meta({ description: "Its pages say only which month, and `publishedAt` is its first day" }),
    publishedAt: z.iso.datetime(),
    title: z.string(),
  })
  .meta({ id: "BrandProductUpdate" });

export const brandProductSchema = brandProductSummarySchema
  .extend({
    brand: brandSummarySchema,
    companyCourses: z
      .array(companyCourseSchema)
      .meta({ description: "What the company teaches about this product, in its page's order" }),
    courses: z
      .array(brandCourseSchema)
      .meta({ description: "Zoonk's own courses about this product, newest first" }),
    helpUrl: z.string().nullable().meta({ description: "Its official documentation or help" }),
    updates: z.array(productUpdateSchema).meta({ description: "Its releases, newest first" }),
    website: z.string().meta({ description: "Its own page on the web" }),
  })
  .meta({ id: "BrandProduct" });

export type BrandProduct = z.infer<typeof brandProductSchema>;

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
    news: brandNewsSchema
      .nullable()
      .meta({ description: "The brand's newest lesson, course, release or job" }),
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

export const followedProductSchema = brandProductSummarySchema
  .extend({
    brand: brandSummarySchema,
    isNew: z
      .boolean()
      .meta({
        description:
          "`news` came out after the person followed the product, and they haven't opened it",
      }),
    news: brandNewsSchema
      .nullable()
      .meta({ description: "The product's newest course, release or job" }),
  })
  .meta({ id: "FollowedProduct" });

export type FollowedProduct = z.infer<typeof followedProductSchema>;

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
