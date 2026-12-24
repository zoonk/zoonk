import {
  brandSummarySchema,
  followableBrandSchema,
  followedBrandSchema,
  sharedCompanySchema,
} from "@zoonk/core/brands/directory/contract";
import { brandOpeningSummarySchema } from "@zoonk/core/brands/openings/contract";
import { planAgreedSchema } from "@zoonk/core/brands/problems/brand-request-contract";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { paginationSchema } from "./common";
import { brandPathParamsSchema } from "./paths";

const DEFAULT_PAGE_SIZE = 50;
const MAX_QUERY_LENGTH = 200;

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

export const brandListSchema = z
  .object({ data: z.array(brandSummarySchema), pagination: paginationSchema })
  .meta({ id: "BrandList" });

export const followedBrandListSchema = z
  .object({
    following: z.array(followedBrandSchema),
    more: z
      .array(followableBrandSchema)
      .meta({ description: "Brands the person doesn't follow, companies that subscribe first" }),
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

export const brandOpeningListSchema = z
  .object({ openings: z.array(brandOpeningSummarySchema) })
  .meta({ id: "BrandOpeningList" });

const MAX_TIME_ZONE_LENGTH = 200;

const companyPlanInputSchema = z
  .object({
    agreed: planAgreedSchema,
    language: z
      .string()
      .min(2)
      .max(10)
      .meta({
        description: "The person's app language. One the company doesn't offer gets its main one",
      }),
    timeZone: z.string().max(MAX_TIME_ZONE_LENGTH).optional(),
  })
  .strict();

export const openingPlanInputSchema = companyPlanInputSchema.meta({ id: "OpeningPlanInput" });

export const academyCoursePlanInputSchema = companyPlanInputSchema.meta({
  id: "AcademyCoursePlanInput",
});

export const brandCoursePathParamsSchema = brandPathParamsSchema
  .extend({
    courseSlug: z
      .string()
      .min(1)
      .meta({ description: "The course's `slug`, in any language it's written in" }),
  })
  .meta({ id: "BrandCoursePathParams" });

export const academyCoursePathParamsSchema = brandPathParamsSchema
  .extend({ courseId: uuidSchema().meta({ description: "A course on the company's page" }) })
  .meta({ id: "AcademyCoursePathParams" });
