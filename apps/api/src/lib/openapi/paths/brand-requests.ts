import { brandRequestInputSchema, brandRequestSchema } from "../schemas/brand-requests";
import { brandPathParamsSchema, brandRequestPathParamsSchema } from "../schemas/paths";
import {
  authenticatedResourceErrors,
  errorResponse,
  jsonBody,
  jsonResponse,
} from "../schemas/responses";

const STORE_APPS = "Apps built from v2.16.0 call it.";

export const brandRequestPaths = {
  "/brand-requests/{requestId}": {
    get: {
      deprecated: true,
      description: `What someone wrote on a company's page, as \`beyond\`. ${STORE_APPS}`,
      operationId: "getBrandRequest",
      requestParams: { path: brandRequestPathParamsSchema },
      responses: {
        "200": jsonResponse(brandRequestSchema, "The request"),
        ...authenticatedResourceErrors,
      },
      summary: "Get what someone wrote on a company's page",
    },
  },
  "/brands/{brandSlug}/requests": {
    post: {
      deprecated: true,
      description: `Answers what someone wrote on a company's page with \`beyond\` at once, so the app offers to learn it on Zoonk. It's theirs alone and gone in a day, and the company never gets it: only POST /brands/{brandSlug}/asks sends it something. ${STORE_APPS}`,
      operationId: "createBrandRequest",
      requestBody: jsonBody(brandRequestInputSchema),
      requestParams: { path: brandPathParamsSchema },
      responses: {
        "201": jsonResponse(brandRequestSchema, "What the app shows"),
        "202": jsonResponse(brandRequestSchema, "Never answered: the apps that call it know it"),
        ...authenticatedResourceErrors,
        "422": errorResponse(
          "`MATERIAL_UNAVAILABLE`: files came without words. They're listed in `details.sourceIds`",
        ),
      },
      summary: "Write on a company's page",
    },
  },
};
