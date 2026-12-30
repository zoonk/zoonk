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
      description: `What someone sent a company from its page, as \`beyond\`. ${STORE_APPS}`,
      operationId: "getBrandRequest",
      requestParams: { path: brandRequestPathParamsSchema },
      responses: {
        "200": jsonResponse(brandRequestSchema, "The request"),
        ...authenticatedResourceErrors,
      },
      summary: "Get a request to a company",
    },
  },
  "/brands/{brandSlug}/requests": {
    post: {
      deprecated: true,
      description: `Sends a company what someone looked for on its page and didn't find, as POST /brands/{brandSlug}/asks does, and answers \`beyond\` at once. ${STORE_APPS}`,
      operationId: "createBrandRequest",
      requestBody: jsonBody(brandRequestInputSchema),
      requestParams: { path: brandPathParamsSchema },
      responses: {
        "201": jsonResponse(brandRequestSchema, "Sent"),
        "202": jsonResponse(brandRequestSchema, "Never answered: the apps that call it know it"),
        ...authenticatedResourceErrors,
        "422": errorResponse(
          "`MATERIAL_UNAVAILABLE`: files came without words, and no company gets a person's files. They're listed in `details.sourceIds`, and nothing is sent",
        ),
      },
      summary: "Send a request to a company",
    },
  },
};
