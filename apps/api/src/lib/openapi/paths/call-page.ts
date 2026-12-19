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
  authenticatedResourceErrors,
  conflictResponse,
  errorResponse,
  jsonBody,
  jsonResponse,
  paymentRequiredResponse,
  tooManyRequestsResponse,
  unprocessableEntityResponse,
} from "../schemas/responses";

const readErrors = { ...authenticatedResourceErrors, "422": unprocessableEntityResponse };

const common = { tags: ["Language"] };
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
      requestBody: jsonBody(callPreparationSchema),
      responses: {
        "200": jsonResponse(callPageSchema, "The introduction is already available"),
        "202": contentWritingResponse("The run preparing the introduction"),
        "402": paymentRequiredResponse,
        "409": conflictResponse,
        "429": tooManyRequestsResponse,
        "503": errorResponse("Calls are paused"),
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
        "200": jsonResponse(unitCallsSchema, "Available practice and saved situations"),
        ...readErrors,
      },
      summary: "List a language goal's current and studied unit calls",
    },
  },
};
