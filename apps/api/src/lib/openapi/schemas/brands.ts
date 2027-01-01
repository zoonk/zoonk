import {
  brandCourseSchema as coreCourseSchema,
  followableBrandSchema as coreFollowableSchema,
  followedProductSchema as coreFollowedProductSchema,
  followedBrandSchema as coreFollowedSchema,
  brandProductSchema as coreProductSchema,
  brandProfileSchema as coreProfileSchema,
  brandSummarySchema as coreSummarySchema,
  sharedCompanySchema,
} from "@zoonk/core/brands/directory/contract";
import { companyCourseSchema } from "@zoonk/core/brands/lessons/company-course";
import { nextCompanyLessonSchema } from "@zoonk/core/brands/lessons/contract";
import { lessonWordsSchema } from "@zoonk/core/brands/lessons/lesson-words-contract";
import { brandOpeningSummarySchema } from "@zoonk/core/brands/openings/contract";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { paginationSchema } from "./common";
import { playableLessonSchema } from "./library-lessons";
import { brandPathParamsSchema } from "./paths";

const DEFAULT_PAGE_SIZE = 50;
const MAX_QUERY_LENGTH = 200;

const STORE_APPS = "apps built from v2.16.0 read it.";

/** What only apps already in the stores read. Core and the web never have it. */
const storeSummaryFields = {
  kind: z
    .enum(["company", "zoonk"])
    .meta({
      deprecated: true,
      description: `\`company\` when \`isClaimed\`, otherwise \`zoonk\`: ${STORE_APPS}`,
    }),
};

const brandSummarySchema = coreSummarySchema
  .extend(storeSummaryFields)
  .meta({ id: "BrandSummary" });

export const brandCourseSchema = coreCourseSchema
  .extend({
    byZoonk: z.boolean().meta({ deprecated: true, description: `Always true: ${STORE_APPS}` }),
    isHowTo: z.boolean().meta({ deprecated: true, description: `Always false: ${STORE_APPS}` }),
    lessons: z
      .array(z.string())
      .meta({ deprecated: true, description: `Always empty: ${STORE_APPS}` }),
  })
  .meta({ id: "BrandCourse" });

const brandProductUseSchema = z
  .object({
    courseIds: z.array(uuidSchema()),
    id: uuidSchema(),
    line: z.string().nullable(),
    title: z.string(),
  })
  .meta({ id: "BrandProductUse" });

const brandGuideSchema = z.object({
  courses: z.array(brandCourseSchema),
  product: brandCourseSchema.shape.product,
});

const brandShelfSchema = z
  .object({
    courses: z.array(brandCourseSchema),
    guides: z.array(brandGuideSchema),
    id: uuidSchema(),
    title: z.string().nullable(),
  })
  .meta({ id: "BrandShelf" });

export const brandProfileSchema = coreProfileSchema
  .extend({
    ...storeSummaryFields,
    allCourses: z
      .array(brandCourseSchema)
      .meta({ description: coreProfileSchema.shape.allCourses.description }),
    courses: z
      .array(z.object({ id: uuidSchema(), slug: z.string(), title: z.string() }))
      .meta({ deprecated: true, description: `The same courses as \`allCourses\`: ${STORE_APPS}` }),
    example: z
      .string()
      .nullable()
      .meta({ deprecated: true, description: `Always null: ${STORE_APPS}` }),
    firstCourses: z
      .array(brandCourseSchema)
      .meta({ deprecated: true, description: `Always empty: ${STORE_APPS}` }),
    shelves: z
      .array(brandShelfSchema)
      .meta({ deprecated: true, description: `Always empty: ${STORE_APPS}` }),
  })
  .meta({ id: "BrandProfile" });

export const brandProductSchema = coreProductSchema
  .extend({
    about: z
      .string()
      .nullable()
      .meta({ deprecated: true, description: `Always null: ${STORE_APPS}` }),
    brand: brandSummarySchema,
    courses: z
      .array(brandCourseSchema)
      .meta({ description: coreProductSchema.shape.courses.description }),
    howTo: z
      .array(uuidSchema())
      .meta({ deprecated: true, description: `Always empty: ${STORE_APPS}` }),
    uses: z
      .array(brandProductUseSchema)
      .meta({ deprecated: true, description: `Always empty: ${STORE_APPS}` }),
  })
  .meta({ id: "BrandProduct" });

const followedBrandSchema = coreFollowedSchema
  .extend(storeSummaryFields)
  .meta({ id: "FollowedBrand" });

const followableBrandSchema = coreFollowableSchema
  .extend(storeSummaryFields)
  .meta({ id: "FollowableBrand" });

const followedProductSchema = coreFollowedProductSchema
  .extend({ brand: brandSummarySchema })
  .meta({ id: "FollowedProduct" });

export const brandLanguageQuerySchema = z
  .object({
    language: z
      .string()
      .min(2)
      .max(10)
      .meta({ description: "The person's app language", examples: ["en"] }),
  })
  .strict()
  .meta({ id: "BrandLanguageQuery" });

export const brandListQuerySchema = brandLanguageQuerySchema
  .extend({
    cursor: z.string().optional().meta({ description: "Pagination cursor" }),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(100)
      .optional()
      .default(DEFAULT_PAGE_SIZE)
      .meta({ description: "Results per page" }),
    query: z
      .string()
      .max(MAX_QUERY_LENGTH)
      .optional()
      .meta({ description: "Words in a brand's name or one of its products' names" }),
  })
  .meta({ id: "BrandListQuery" });

export const brandIdPathParamsSchema = z
  .object({ brandId: uuidSchema().meta({ description: "Brand ID" }) })
  .meta({ id: "BrandIdPathParams" });

export const productIdPathParamsSchema = z
  .object({ productId: uuidSchema().meta({ description: "Product ID" }) })
  .meta({ id: "ProductIdPathParams" });

export const brandProductPathParamsSchema = brandPathParamsSchema
  .extend({
    productSlug: z.string().min(1).meta({ description: "The product's name in its address" }),
  })
  .meta({ id: "BrandProductPathParams" });

export const brandListSchema = z
  .object({ data: z.array(brandSummarySchema), pagination: paginationSchema })
  .meta({ id: "BrandList" });

export const followedBrandListSchema = z
  .object({
    following: z.array(followedBrandSchema),
    more: z
      .array(followableBrandSchema)
      .meta({ description: "Brands the person doesn't follow, companies that subscribe first" }),
    products: z
      .array(followedProductSchema)
      .meta({ description: "Products the person follows, the newest news first" }),
  })
  .meta({ id: "FollowedBrandList" });

export const sharedCompanyListSchema = z
  .object({ companies: z.array(sharedCompanySchema).meta({ description: "By name" }) })
  .meta({ id: "SharedCompanyList" });

export const brandNewsItemSchema = z
  .object({
    brand: followedBrandSchema
      .nullable()
      .meta({
        description:
          "The followed brand with the newest thing of the last week they haven't opened",
      }),
  })
  .meta({ id: "FollowedBrandNews" });

export const brandFollowSchema = z.object({ following: z.boolean() }).meta({ id: "BrandFollow" });

export const brandFollowStateSchema = brandFollowSchema
  .extend({
    needsAgreement: z
      .boolean()
      .meta({
        description:
          "Following shares the person's name and email with the company, which they haven't accepted yet. Following then needs `agreed`",
      }),
  })
  .meta({ id: "BrandFollowState" });

export const brandOpeningPathParamsSchema = brandPathParamsSchema
  .extend({ openingSlug: z.string().min(1).meta({ description: "The job's name in its address" }) })
  .meta({ id: "BrandOpeningPathParams" });

export const openingIdPathParamsSchema = z
  .object({ openingId: uuidSchema().meta({ description: "The job's `id`" }) })
  .meta({ id: "OpeningIdPathParams" });

export const brandOpeningListSchema = z
  .object({ openings: z.array(brandOpeningSummarySchema) })
  .meta({ id: "BrandOpeningList" });

const MAX_TIME_ZONE_LENGTH = 200;

export const openingPlanInputSchema = z
  .object({
    agreed: z
      .boolean()
      .optional()
      .meta({
        description:
          "The person accepted what the company sees about them, after `CONSENT_NEEDED` made the app ask. Kept for good. Ignored on a company's own site, which can't accept for them",
      }),
    language: z
      .string()
      .min(2)
      .max(10)
      .meta({
        description: "The person's app language. One the company doesn't offer gets its main one",
      }),
    timeZone: z.string().max(MAX_TIME_ZONE_LENGTH).optional(),
  })
  .strict()
  .meta({ id: "OpeningPlanInput" });

export const brandPlanSchema = z
  .object({
    generationId: z
      .string()
      .nullable()
      .meta({
        description:
          "The run preparing the plan: stream GET /generations/{generationId}/events until `goalReady`. `firstLessonReady` carries the lesson the plan opens on. Null when its start failed: POST /goals/{goalId}/generations starts it",
      }),
    goalId: uuidSchema(),
  })
  .meta({ id: "BrandPlan" });

export const brandCoursePathParamsSchema = brandPathParamsSchema
  .extend({
    courseSlug: z
      .string()
      .min(1)
      .meta({ description: "The course's `slug`, in any language it's written in" }),
  })
  .meta({ id: "BrandCoursePathParams" });

export const companyLessonQuerySchema = brandLanguageQuerySchema
  .extend({
    lesson: z
      .string()
      .min(1)
      .optional()
      .meta({
        description:
          "Which lesson of a course: its `slug` there, in any language it's written in. Left out for a lesson by itself",
      }),
  })
  .meta({ id: "CompanyLessonQuery" });

export const lessonVisitPathParamsSchema = brandPathParamsSchema
  .extend({ lessonId: uuidSchema().meta({ description: "A lesson on the company's page" }) })
  .meta({ id: "LessonVisitPathParams" });

export const companyLessonSchema = z
  .object({
    brand: brandSummarySchema,
    course: companyCourseSchema,
    lesson: playableLessonSchema,
    next: nextCompanyLessonSchema.nullable(),
  })
  .meta({ id: "CompanyLesson" });

export const companyCoursePageSchema = z
  .object({ brand: brandSummarySchema, course: companyCourseSchema })
  .meta({ id: "CompanyCoursePage" });

export const companyLessonWordsSchema = z
  .object({ lessons: z.array(lessonWordsSchema) })
  .meta({ id: "CompanyLessonWordsResponse" });
