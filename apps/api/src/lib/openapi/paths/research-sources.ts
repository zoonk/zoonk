import { materialQuestionInputSchema } from "@zoonk/core/library/sources/material-question-contract";
import { goalPathParamsSchema } from "../schemas/paths";
import {
  createResearchRequestSchema,
  createUploadRequestSchema,
  freshnessCommandRequestSchema,
  freshnessCommandResponseSchema,
  materialQuestionAnswerSchema,
  researchPathParamsSchema,
  researchResourceSchema,
  researchStartSchema,
  sourcePathParamsSchema,
  sourceResourceSchema,
  uploadResourceSchema,
  uploadTokenRequestSchema,
  uploadTokenResponseSchema,
} from "../schemas/research-sources";
import {
  authenticatedErrors,
  authenticatedResourceErrors,
  badRequestResponse,
  errorResponse,
  forbiddenResponse,
  guestRefusalResponse,
  jsonBody,
  jsonResponse,
  notFoundResponse,
  paymentRequiredResponse,
  tooManyRequestsResponse,
  unauthorizedResponse,
  unprocessableEntityResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { staffApprovalResponses } from "../schemas/staff-approval";
import { OPTIONAL_AUTHENTICATION_SECURITY, PUBLIC_SECURITY } from "../security";

export const researchSourcePaths = {
  "/freshness/commands": {
    post: {
      operationId: "sendFreshnessCommand",
      requestBody: jsonBody(freshnessCommandRequestSchema),
      responses: {
        "200": jsonResponse(
          freshnessCommandResponseSchema,
          "A check or a reading started, or the checks stopped",
        ),
        ...authenticatedResourceErrors,
        ...staffApprovalResponses,
      },
      summary: "Check an exam or source now, read an exam's notice again, or stop checks (staff)",
    },
  },
  "/goals/{goalId}/upload-request": {
    delete: {
      description:
        "The learner doesn't have the document (the notice isn't out yet, the teacher shared nothing): the ask leaves Plan and Today, and the plan keeps following the goal as typed.",
      operationId: "dismissGoalUploadRequest",
      requestParams: { path: goalPathParamsSchema },
      responses: { "204": { description: "Dismissed" }, ...authenticatedResourceErrors },
      summary: "Dismiss what research asked to upload",
    },
  },
  "/material-questions": {
    post: {
      operationId: "askMaterialQuestion",
      requestBody: jsonBody(materialQuestionInputSchema),
      responses: {
        "200": jsonResponse(
          materialQuestionAnswerSchema,
          "The answer from the learner's material, with the pages it came from",
        ),
        ...authenticatedErrors,
        "402": paymentRequiredResponse,
        "403": forbiddenResponse,
        "404": notFoundResponse,
        "409": errorResponse(
          "An attached source is still being read (`materialReading`); no assist is claimed",
        ),
        "429": tooManyRequestsResponse,
      },
      summary: "Ask a question about your own material",
    },
  },
  "/research": {
    post: {
      description:
        "Starts research for one of the learner's goals: an exam's blueprint, the current law or documentation a goal depends on, or a big learn goal's reference syllabi. Research runs once per goal: asking again returns the run that researched it, running or done, and only a failed run starts over, which counts as small AI help (a refusal is `SLOW_DOWN` or `USAGE_LIMIT_REACHED`). With `sourceIds`, the learner's own uploads, it answers the goal's open upload request, once: the ask is cleared at once, research reads the uploads instead of searching, and the goal's curriculum is rebuilt from them once research has read them. Each upload answers a goal's request once. A pending read settles before research starts, and when none of the uploads yield text the request reopens.",
      operationId: "createResearch",
      requestBody: jsonBody(createResearchRequestSchema),
      responses: {
        "202": jsonResponse(
          researchStartSchema,
          "Research started, or the goal's research run to follow",
        ),
        ...authenticatedResourceErrors,
        "402": paymentRequiredResponse,
        "403": guestRefusalResponse,
        "409": errorResponse(
          "The goal has no upload request to answer (`CONFLICT`), or research already read every upload in an earlier answer to this goal (`UPLOAD_ALREADY_READ`): sending the same document again reads nothing new, so the learner needs a different one",
        ),
        "422": errorResponse("No readable text in the submitted uploads (`UPLOAD_UNREADABLE`)"),
        "429": tooManyRequestsResponse,
      },
      summary: "Research the dated sources a goal depends on",
    },
  },
  "/research/{researchId}": {
    get: {
      operationId: "getResearch",
      requestParams: { path: researchPathParamsSchema },
      responses: {
        "200": jsonResponse(
          researchResourceSchema,
          "The research run and, once completed, its result",
        ),
        "400": validationErrorResponse,
        "404": notFoundResponse,
      },
      security: PUBLIC_SECURITY,
      summary: "Get a research run",
    },
  },
  "/sources/{sourceId}": {
    get: {
      operationId: "getSource",
      requestParams: { path: sourcePathParamsSchema },
      responses: {
        "200": jsonResponse(sourceResourceSchema, "The source"),
        "400": validationErrorResponse,
        "404": notFoundResponse,
      },
      security: OPTIONAL_AUTHENTICATION_SECURITY,
      summary: "Get a source",
    },
  },
  "/uploads": {
    post: {
      description:
        "Each file or link needs an available upload before the server reads it. Registration uses the file's reservation if still valid. Otherwise it checks the allowance again. Only new material added to the learner's library counts. An unreadable file, a failed download or a copy of material already added returns the upload. Pasted text counts only for guests. A refusal is `USAGE_LIMIT_REACHED` once the plan's uploads are used up, with `details.limit` saying which cap (403 asks a guest to create an account, 402 a free learner to subscribe or come back, 429 Plus to come back after it resets), or `SLOW_DOWN` (429) under fair use. A guest's material is one photo or one page of at most 12,000 characters: past that the whole upload is refused with 403 `SIGN_UP_REQUIRED` and `details.bound` (`pages` or `characters`), and nothing is stored or cut.",
      operationId: "createUpload",
      requestBody: jsonBody(createUploadRequestSchema),
      responses: {
        "201": jsonResponse(uploadResourceSchema, "Upload stored"),
        "400": badRequestResponse,
        "401": unauthorizedResponse,
        "402": paymentRequiredResponse,
        "403": forbiddenResponse,
        "404": notFoundResponse,
        "422": unprocessableEntityResponse,
        "429": tooManyRequestsResponse,
      },
      summary: "Register an uploaded file, or pasted text or link, as a source",
    },
  },
  "/uploads/tokens": {
    post: {
      description:
        "Sketch photos require payload.sketch and a new `sources/{userId}/sketch-{attemptId}.jpg` per take. Only JPEG up to 2 MiB is accepted. One token per ungraded attempt is valid for 15 minutes, with at most 30 photos per rolling day. Photos expire after one day and use no material allowance. A material file reserves one upload until the token expires or POST /uploads registers the file. Signing the same path again during the reservation uses the same slot and expiry. An unused reservation expires automatically. The file is stored at exactly that path and never replaces a stored file, so each file needs a new path. A guest's material file may be at most 5 MiB; an account's 20 MiB. Refused with `USAGE_LIMIT_REACHED` once the plan's uploads are used up, with `details.limit` saying which cap (403 for a guest, 402 for a free learner, 429 for Plus), or `SLOW_DOWN` (429) under fair use.",
      operationId: "createUploadToken",
      requestBody: jsonBody(uploadTokenRequestSchema),
      responses: {
        "200": jsonResponse(
          uploadTokenResponseSchema,
          "A signed, short-lived URL payload to upload one file straight to Blob storage",
        ),
        "400": badRequestResponse,
        "401": unauthorizedResponse,
        "402": paymentRequiredResponse,
        "403": forbiddenResponse,
        "429": tooManyRequestsResponse,
      },
      summary: "Sign a file upload",
    },
  },
};
