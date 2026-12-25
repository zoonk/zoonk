import { z } from "zod";
import { errorSchema } from "./common";

export function jsonResponse<TSchema extends z.ZodType>(schema: TSchema, description: string) {
  return { content: { "application/json": { schema } }, description };
}

export function jsonBody<TSchema extends z.ZodType>(schema: TSchema, required = true) {
  return { content: { "application/json": { schema } }, required };
}

export function errorResponse(description: string) {
  return jsonResponse(errorSchema, description);
}

const generationLocationHeader = z.object({
  Location: z
    .string()
    .meta({ description: "The run's status URL: GET /generations/{generationId}" }),
});

const optionalGenerationLocationHeader = z.object({
  Location: z
    .string()
    .optional()
    .meta({
      description: "The run's status URL, once it has one: GET /generations/{generationId}",
    }),
});

export function acceptedResponse<TSchema extends z.ZodType>(schema: TSchema, description: string) {
  return { ...jsonResponse(schema, description), headers: generationLocationHeader };
}

/** For a request that can be accepted before its run has a status URL. */
export function acceptedBeforeRunResponse<TSchema extends z.ZodType>(
  schema: TSchema,
  description: string,
) {
  return { ...jsonResponse(schema, description), headers: optionalGenerationLocationHeader };
}

export const validationErrorResponse = errorResponse("Validation error");
export const badRequestResponse = errorResponse("Bad request");
export const conflictResponse = errorResponse("Conflict");
export const unauthorizedResponse = errorResponse("Authentication required");
export const forbiddenResponse = errorResponse("Request forbidden");
export const internalErrorResponse = errorResponse("Internal server error");
export const serviceUnavailableResponse = errorResponse(
  "Workflow state temporarily unavailable (`SERVICE_UNAVAILABLE`). Retry the read.",
);
export const notFoundResponse = errorResponse("Resource not found");
export const paymentRequiredResponse = errorResponse("Subscription required");
export const tooManyRequestsResponse = errorResponse("Too many requests");
export const unprocessableEntityResponse = errorResponse(
  "The request is valid but cannot be applied to the resource",
);

export const authenticatedErrors = {
  "400": validationErrorResponse,
  "401": unauthorizedResponse,
} as const;

export const authenticatedResourceErrors = {
  ...authenticatedErrors,
  "404": notFoundResponse,
} as const;

export const guestRefusalResponse = errorResponse(
  "A guest is asked to create a free account, where their work moves: their own cap is used (`USAGE_LIMIT_REACHED` with `details.limit`), or the day's AI budget all guests share is spent (`SIGN_UP_REQUIRED`)",
);

export const smallAiHelpRefusalResponses = {
  "402": errorResponse("A free learner reached today's AI budget (`USAGE_LIMIT_REACHED`)"),
  "403": guestRefusalResponse,
  "429": errorResponse(
    "`SLOW_DOWN`: try again after `Retry-After`; or a Plus learner reached today's AI budget (`USAGE_LIMIT_REACHED`), back tomorrow",
  ),
} as const;
