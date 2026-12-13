import {
  callHistoryQuerySchema,
  callHistorySchema,
  callPageSchema,
  callPreparationSchema,
  callSourceSchema,
  unitCallsSchema,
} from "@zoonk/core/language/conversations/call-page-contract";
import { contentWritingResponse } from "../schemas/content-writing";
import { goalPathParamsSchema } from "../schemas/paths";
import {
  conflictResponse,
  jsonResponse,
  notFoundResponse,
  paymentRequiredResponse,
  tooManyRequestsResponse,
  unauthorizedResponse,
  unprocessableEntityResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { AUTHENTICATED_SECURITY } from "../security";

const readErrors = {
  "400": validationErrorResponse,
  "401": unauthorizedResponse,
  "404": notFoundResponse,
  "422": unprocessableEntityResponse,
};

const common = { security: AUTHENTICATED_SECURITY, tags: ["Language"] };
export const callPagePaths = {
  "/call-page": {
    get: {
      ...common,
      operationId: "getCallPage",
      requestParams: { query: callSourceSchema },
      responses: {
        "200": jsonResponse(
          callPageSchema,
          "A saved introduction, waiting conversation or unwritten call",
        ),
        ...readErrors,
      },
      summary: "Read a call before starting it",
    },
    post: {
      ...common,
      description:
        "A private situation uses a learner-chosen scenarioId scoped to the language goal. Repeating that id joins the original preparation. No call time is used.",
      operationId: "prepareCall",
      requestBody: {
        content: { "application/json": { schema: callPreparationSchema } },
        required: true,
      },
      responses: {
        "200": jsonResponse(callPageSchema, "The introduction is already available"),
        "202": contentWritingResponse("The run preparing the introduction"),
        "402": paymentRequiredResponse,
        "409": conflictResponse,
        "429": tooManyRequestsResponse,
        "503": { ...conflictResponse, description: "Calls are paused" },
        ...readErrors,
      },
      summary: "Prepare a call without starting it",
    },
  },
  "/goals/{goalId}/calls": {
    get: {
      ...common,
      operationId: "listCalls",
      requestParams: { path: goalPathParamsSchema, query: callHistoryQuerySchema },
      responses: {
        "200": jsonResponse(callHistorySchema, "Completed calls, newest first"),
        ...readErrors,
      },
      summary: "List a goal's completed calls",
    },
  },
  "/goals/{goalId}/unit-calls": {
    get: {
      ...common,
      operationId: "listUnitCalls",
      requestParams: { path: goalPathParamsSchema },
      responses: {
        "200": jsonResponse(
          unitCallsSchema,
          "Available practice, saved situations and remaining call time",
        ),
        ...readErrors,
      },
      summary: "List a language goal's current and studied unit calls",
    },
  },
};
