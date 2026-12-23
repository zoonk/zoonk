import {
  brandPlanInputSchema,
  brandRequestInputSchema,
  brandRequestViewSchema,
} from "@zoonk/core/brands/problems/brand-request-contract";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { brandPathParamsSchema, brandRequestPathParamsSchema } from "../schemas/paths";
import {
  authenticatedResourceErrors,
  errorResponse,
  guestRefusalResponse,
  jsonBody,
  jsonResponse,
  smallAiHelpRefusalResponses,
  tooManyRequestsResponse,
} from "../schemas/responses";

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

export const brandRequestPaths = {
  "/brand-requests/{requestId}": {
    get: {
      description:
        "What a person brought to a company's page, as it stands. Only they can read it, and on a company's own site only the requests made to that company exist.",
      operationId: "getBrandRequest",
      requestParams: { path: brandRequestPathParamsSchema },
      responses: {
        "200": jsonResponse(brandRequestViewSchema, "The request"),
        ...authenticatedResourceErrors,
      },
      summary: "Get a request to a company",
    },
  },
  "/brand-requests/{requestId}/generations": {
    post: {
      description:
        "Reads a request again after its reading failed, or starts a reading that never started. One still being read is followed instead (202 with its `generationId`), and one already understood needs none (200). Reading a failed one again is one of the person's small AI calls.",
      operationId: "createBrandRequestGeneration",
      requestParams: { path: brandRequestPathParamsSchema },
      responses: {
        "200": jsonResponse(brandRequestViewSchema, "Already understood"),
        "202": jsonResponse(brandRequestViewSchema, "A run is reading it"),
        ...authenticatedResourceErrors,
        ...smallAiHelpRefusalResponses,
      },
      summary: "Read a request to a company again",
    },
  },
  "/brand-requests/{requestId}/goals": {
    post: {
      description:
        "Starts the plan of a request the company can help with: 4 to 10 lessons that use what it offers. When a file came with it, or its first lesson isn't written yet, the plan opens on a short lesson about the person's own case, which only they can see. The goal belongs to that company. Started on a company's own site it's current only there; started anywhere else it becomes the person's current goal. The same problem brought again opens the plan already under way there (200), with a new opening when it came with a file. Guests can call it. It counts against the goal limits.",
      operationId: "createBrandRequestGoal",
      requestBody: jsonBody(brandPlanInputSchema, false),
      requestParams: { path: brandRequestPathParamsSchema },
      responses: {
        "200": jsonResponse(brandPlanSchema, "The plan already under way"),
        "201": jsonResponse(brandPlanSchema, "The plan it started"),
        ...authenticatedResourceErrors,
        "403": guestRefusalResponse,
        "409": errorResponse(
          "`CONSENT_NEEDED`: an account hasn't accepted what the company in `details.brandSlug` sees about them. Ask once, then send `agreed`; a company's own site sends them to /continue on zoonk.com instead. Nothing is started",
        ),
        "422": errorResponse("The request isn't one the company can help with, so it has no plan"),
        "429": tooManyRequestsResponse,
      },
      summary: "Start the plan of a request to a company",
    },
  },
  "/brands/{brandSlug}/requests": {
    post: {
      description:
        "Saves what a person brings to a company's page, words, files or a problem the page suggests, and starts reading it (202): stream GET /generations/{generationId}/events, then read the request again. A suggested problem is understood at once (201), with nothing charged. The same words and files sent again while they're being read answer with that request, read once. A page nobody has claimed answers only from its own site, opened with its private link; from anywhere else, once taken down, or for another company than the site's, it answers 404. Reading is one of the person's small AI calls. Guests can call it.",
      operationId: "createBrandRequest",
      requestBody: jsonBody(brandRequestInputSchema),
      requestParams: { path: brandPathParamsSchema },
      responses: {
        "201": jsonResponse(brandRequestViewSchema, "Understood at once"),
        "202": jsonResponse(brandRequestViewSchema, "Saved; a run is reading it"),
        ...authenticatedResourceErrors,
        ...smallAiHelpRefusalResponses,
        "422": errorResponse(
          "`MATERIAL_UNAVAILABLE`: ids in `sourceIds` name none of the person's uploads, listed in `details.sourceIds`. Nothing is saved or charged",
        ),
      },
      summary: "Bring a problem to a company",
    },
  },
};
