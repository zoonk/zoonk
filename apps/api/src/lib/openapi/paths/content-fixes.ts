import {
  contentFixBatchDecisionRequestSchema,
  contentFixBatchPathParamsSchema,
  contentFixDecisionResponseSchema,
  contentFixMediaRetryResponseSchema,
  contentFixPathParamsSchema,
} from "../schemas/content-fixes";
import {
  authenticatedErrors,
  forbiddenResponse,
  jsonResponse,
  notFoundResponse,
} from "../schemas/responses";

const errorResponses = {
  ...authenticatedErrors,
  "403": forbiddenResponse,
  "404": notFoundResponse,
};

export const contentFixPaths = {
  "/content-fix-batches/{batchId}/decisions": {
    post: {
      description:
        "Approves the batch's fixes that hold the challenge a passkey assertion signed, then applies each in its own transaction, in proposal order: a fix applies only while every field still holds its recorded value, and otherwise ends stale with nothing changed. `resume` applies what the same approver already approved but didn't finish. `reject` rejects the fixes still waiting for review, without a passkey, since it changes no content. A repeat returns where the batch stands. Staff sessions only; a CLI login can't decide.",
      operationId: "createContentFixBatchDecision",
      requestBody: {
        content: { "application/json": { schema: contentFixBatchDecisionRequestSchema } },
      },
      requestParams: { path: contentFixBatchPathParamsSchema },
      responses: {
        "200": jsonResponse(
          contentFixDecisionResponseSchema,
          "Where each fix of the batch stands, or why the approval wasn't accepted",
        ),
        ...errorResponses,
      },
      summary: "Approve or reject a batch of content fixes (staff)",
    },
  },
  "/content-fixes/{fixId}/media-retries": {
    post: {
      description:
        "Makes a proposed fix's failed clips, pictures and icons again in the background, as proposing did, once nothing else of its media is still being made. It changes no content and needs no passkey. A repeat finds nothing left to retry. Staff sessions only; a CLI login can't retry.",
      operationId: "createContentFixMediaRetry",
      requestParams: { path: contentFixPathParamsSchema },
      responses: {
        "200": jsonResponse(
          contentFixMediaRetryResponseSchema,
          "How many failed media are being made again",
        ),
        ...errorResponses,
      },
      summary: "Retry a content fix's failed media (staff)",
    },
  },
};
