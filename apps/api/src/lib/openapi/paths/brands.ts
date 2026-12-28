import { brandCourseSchema, followBrandInputSchema } from "@zoonk/core/brands/directory/contract";
import { brandOpeningSchema } from "@zoonk/core/brands/openings/contract";
import {
  academyCoursePathParamsSchema,
  academyCoursePlanInputSchema,
  brandCoursePathParamsSchema,
  brandFollowSchema,
  brandFollowStateSchema,
  brandIdPathParamsSchema,
  brandLanguageQuerySchema,
  brandListQuerySchema,
  brandListSchema,
  brandNewsItemSchema,
  brandOpeningListSchema,
  brandOpeningPathParamsSchema,
  brandProductPathParamsSchema,
  brandProductSchema,
  brandProfileSchema,
  followedBrandListSchema,
  openingPlanInputSchema,
  productIdPathParamsSchema,
  sharedCompanyListSchema,
} from "../schemas/brands";
import { brandPathParamsSchema } from "../schemas/paths";
import {
  authenticatedErrors,
  authenticatedResourceErrors,
  errorResponse,
  guestRefusalResponse,
  jsonBody,
  jsonResponse,
  notFoundResponse,
  tooManyRequestsResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { PUBLIC_SECURITY } from "../security";
import { brandPlanSchema } from "./brand-requests";

export const brandPaths = {
  "/brands": {
    get: {
      description:
        "Every brand with a public page: companies that subscribe, then the others that run theirs, then brands with a public course Zoonk wrote about their products, each group by name.",
      operationId: "listBrands",
      requestParams: { query: brandListQuerySchema },
      responses: {
        "200": jsonResponse(brandListSchema, "A page of brands"),
        "400": validationErrorResponse,
      },
      security: PUBLIC_SECURITY,
      summary: "List brands",
    },
  },
  "/brands/{brandSlug}": {
    get: {
      description:
        "A brand's public profile. One whose page nobody has claimed is found only when Zoonk has a public course about its products in this language, and a page taken down never is.",
      operationId: "getBrand",
      requestParams: { path: brandPathParamsSchema, query: brandLanguageQuerySchema },
      responses: {
        "200": jsonResponse(brandProfileSchema, "The brand"),
        "400": validationErrorResponse,
        "404": notFoundResponse,
      },
      security: PUBLIC_SECURITY,
      summary: "Get a brand",
    },
  },
  "/brands/{brandSlug}/courses/by-slug/{courseSlug}": {
    get: {
      description:
        "The course at an address on a company's page, in the language asked for, or in the address's own when it isn't written in that one. A course the company hid and a page nobody has claimed aren't found.",
      operationId: "getBrandCourse",
      requestParams: { path: brandCoursePathParamsSchema, query: brandLanguageQuerySchema },
      responses: {
        "200": jsonResponse(brandCourseSchema, "The course"),
        "400": validationErrorResponse,
        "404": notFoundResponse,
      },
      security: PUBLIC_SECURITY,
      summary: "Get a company's course by its address",
    },
  },
  "/brands/{brandSlug}/courses/{courseId}/goals": {
    post: {
      description:
        "Starts the plan that takes one of the courses on a company's page, or opens the one they have: the lessons the page lists, in that order. It becomes their current goal. A course the company hid starts nothing new and keeps the plans it has. It counts against the goal limits.",
      operationId: "createBrandCourseGoal",
      requestBody: jsonBody(academyCoursePlanInputSchema),
      requestParams: { path: academyCoursePathParamsSchema },
      responses: {
        "200": jsonResponse(brandPlanSchema, "The plan already under way"),
        "201": jsonResponse(brandPlanSchema, "The plan it started"),
        ...authenticatedResourceErrors,
        "403": guestRefusalResponse,
        "409": errorResponse(
          "`CONSENT_NEEDED`: the person hasn't accepted what the company in `details.brandSlug` sees about them. Ask once, then send `agreed`; a company's own site sends them to /continue on zoonk.com instead. Nothing is started",
        ),
        "429": tooManyRequestsResponse,
      },
      summary: "Start a company's course",
    },
  },
  "/brands/{brandSlug}/openings": {
    get: {
      description: "The jobs a company takes applications for now, by title.",
      operationId: "listBrandOpenings",
      requestParams: { path: brandPathParamsSchema },
      responses: {
        "200": jsonResponse(brandOpeningListSchema, "The company's open jobs"),
        "400": validationErrorResponse,
        "404": notFoundResponse,
      },
      security: PUBLIC_SECURITY,
      summary: "List a company's jobs",
    },
  },
  "/brands/{brandSlug}/openings/{openingSlug}": {
    get: {
      description:
        "One of a company's jobs. A closed one is still found, since people may be preparing for it.",
      operationId: "getBrandOpening",
      requestParams: { path: brandOpeningPathParamsSchema, query: brandLanguageQuerySchema },
      responses: {
        "200": jsonResponse(brandOpeningSchema, "The job"),
        "400": validationErrorResponse,
        "404": notFoundResponse,
      },
      security: PUBLIC_SECURITY,
      summary: "Get a company's job",
    },
  },
  "/brands/{brandSlug}/openings/{openingSlug}/goals": {
    post: {
      description:
        "Starts the plan that prepares the person for a job, or opens the one they have: up to 10 lessons, first on how the company works, then on what the job asks for, ending in a practice interview. It becomes their current goal. The company sees that they're preparing, never what they answer. It counts against the goal limits.",
      operationId: "createBrandOpeningGoal",
      requestBody: jsonBody(openingPlanInputSchema),
      requestParams: { path: brandOpeningPathParamsSchema },
      responses: {
        "200": jsonResponse(brandPlanSchema, "The plan already under way"),
        "201": jsonResponse(brandPlanSchema, "The plan it started"),
        ...authenticatedResourceErrors,
        "402": errorResponse(
          "`PLUS_REQUIRED`: the company doesn't pay for this (`isPaidByCompany`), so it takes the person's own Plus",
        ),
        "403": guestRefusalResponse,
        "409": errorResponse(
          "`CONSENT_NEEDED`: the person hasn't accepted what the company in `details.brandSlug` sees about them. Ask once, then send `agreed`; a company's own site sends them to /continue on zoonk.com instead. `OPENING_CLOSED`: the company closed the job. Nothing is started",
        ),
        "429": tooManyRequestsResponse,
      },
      summary: "Prepare for a company's job",
    },
  },
  "/brands/{brandSlug}/products/{productSlug}": {
    get: {
      description:
        "One of a brand's products, with what people do with it and the courses about it. Found while the brand is.",
      operationId: "getBrandProduct",
      requestParams: { path: brandProductPathParamsSchema, query: brandLanguageQuerySchema },
      responses: {
        "200": jsonResponse(brandProductSchema, "The product"),
        "400": validationErrorResponse,
        "404": notFoundResponse,
      },
      security: PUBLIC_SECURITY,
      summary: "Get a brand's product",
    },
  },
  "/me/brands": {
    get: {
      description:
        "The brands and products the person follows, newest news first, and the other brands they could.",
      operationId: "listFollowedBrands",
      requestParams: { query: brandLanguageQuerySchema },
      responses: {
        "200": jsonResponse(followedBrandListSchema, "The person's brands"),
        ...authenticatedErrors,
      },
      summary: "List followed brands",
    },
  },
  "/me/brands/news": {
    get: {
      description: "One new thing from a followed brand, until it's opened or a week old.",
      operationId: "getFollowedBrandNews",
      requestParams: { query: brandLanguageQuerySchema },
      responses: {
        "200": jsonResponse(brandNewsItemSchema, "The newest news, or null"),
        ...authenticatedErrors,
      },
      summary: "Get what's new from followed brands",
    },
  },
  "/me/brands/sharing": {
    get: {
      description:
        "Companies the person agreed to share their details with, on a company's site or by following it. A company that stopped paying is included, since it sees them again once it pays. Not available on a company's site.",
      operationId: "listSharedCompanies",
      responses: {
        "200": jsonResponse(sharedCompanyListSchema, "The companies"),
        ...authenticatedErrors,
      },
      summary: "List companies the person shares with",
    },
  },
  "/me/brands/{brandId}/follow": {
    delete: {
      description:
        "Stops following. A company that saw the person only as a follower no longer sees them, unless they follow one of its products.",
      operationId: "unfollowBrand",
      requestParams: { path: brandIdPathParamsSchema },
      responses: {
        "200": jsonResponse(brandFollowSchema, "Not followed"),
        ...authenticatedResourceErrors,
      },
      summary: "Unfollow a brand",
    },
    get: {
      description: "Whether the person follows this brand.",
      operationId: "getBrandFollow",
      requestParams: { path: brandIdPathParamsSchema },
      responses: {
        "200": jsonResponse(brandFollowStateSchema, "The person's follow"),
        ...authenticatedResourceErrors,
      },
      summary: "Get a brand follow",
    },
    put: {
      description:
        "Follows a brand. A company that subscribes sees the name and email of an account that follows it, so without `agreed` the first follow answers 409 and saves nothing. Guests share neither and never need it.",
      operationId: "followBrand",
      requestBody: jsonBody(followBrandInputSchema),
      requestParams: { path: brandIdPathParamsSchema },
      responses: {
        "200": jsonResponse(brandFollowSchema, "Followed"),
        ...authenticatedResourceErrors,
        "409": errorResponse("`AGREEMENT_NEEDED`: send `agreed` once the person accepted"),
      },
      summary: "Follow a brand",
    },
  },
  "/me/brands/{brandId}/news-views": {
    post: {
      description: "Records that the person opened what's new from a brand they follow.",
      operationId: "createBrandNewsView",
      requestParams: { path: brandIdPathParamsSchema },
      responses: { "204": { description: "Recorded" }, ...authenticatedResourceErrors },
      summary: "Mark a brand's news as opened",
    },
  },
  "/me/brands/{brandId}/sharing": {
    delete: {
      description:
        "Takes back everything the person agreed to with this company: it stops seeing them at once, they stop following it and its products, and they're logged out of its own address. Their plans stay. Safe to repeat. Not available on a company's site.",
      operationId: "stopSharingWithCompany",
      requestParams: { path: brandIdPathParamsSchema },
      responses: { "204": { description: "No longer shared" }, ...authenticatedErrors },
      summary: "Stop sharing with a company",
    },
  },
  "/me/products/{productId}/follow": {
    delete: {
      description:
        "Stops following. A company that saw the person only as a follower no longer sees them once they follow neither it nor its other products.",
      operationId: "unfollowProduct",
      requestParams: { path: productIdPathParamsSchema },
      responses: {
        "200": jsonResponse(brandFollowSchema, "Not followed"),
        ...authenticatedResourceErrors,
      },
      summary: "Unfollow a product",
    },
    get: {
      description: "Whether the person follows this product.",
      operationId: "getProductFollow",
      requestParams: { path: productIdPathParamsSchema },
      responses: {
        "200": jsonResponse(brandFollowStateSchema, "The person's follow"),
        ...authenticatedResourceErrors,
      },
      summary: "Get a product follow",
    },
    put: {
      description:
        "Follows a brand's product. The company that makes it sees the name and email of an account that follows it when it subscribes, on the one agreement for all its pages, so without `agreed` the first follow answers 409 and saves nothing. Guests share neither and never need it.",
      operationId: "followProduct",
      requestBody: jsonBody(followBrandInputSchema),
      requestParams: { path: productIdPathParamsSchema },
      responses: {
        "200": jsonResponse(brandFollowSchema, "Followed"),
        ...authenticatedResourceErrors,
        "409": errorResponse("`AGREEMENT_NEEDED`: send `agreed` once the person accepted"),
      },
      summary: "Follow a product",
    },
  },
  "/me/products/{productId}/news-views": {
    post: {
      description: "Records that the person opened what's new from a product they follow.",
      operationId: "createProductNewsView",
      requestParams: { path: productIdPathParamsSchema },
      responses: { "204": { description: "Recorded" }, ...authenticatedResourceErrors },
      summary: "Mark a product's news as opened",
    },
  },
};
