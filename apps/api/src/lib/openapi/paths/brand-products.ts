import { followBrandInputSchema } from "@zoonk/core/brands/directory/contract";
import {
  brandFollowSchema,
  brandFollowStateSchema,
  brandLanguageQuerySchema,
  brandProductPathParamsSchema,
  brandProductSchema,
  productIdPathParamsSchema,
} from "../schemas/brands";
import {
  authenticatedResourceErrors,
  errorResponse,
  jsonBody,
  jsonResponse,
  notFoundResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { PUBLIC_SECURITY } from "../security";

export const brandProductPaths = {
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
