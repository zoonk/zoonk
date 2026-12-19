import { authenticatedResourceErrors, jsonBody, jsonResponse } from "../schemas/responses";
import {
  reviewFlagPathParamsSchema,
  reviewFlagRewriteRequestSchema,
  reviewFlagRewriteSchema,
} from "../schemas/review-flags";
import { staffApprovalResponses } from "../schemas/staff-approval";

export const reviewFlagPaths = {
  "/library/review-flags/{flagId}/rewrites": {
    post: {
      description:
        "Rewrites what one open review flag names, now instead of in the daily sweep: a lesson built on a source that changed leaves play until its new version, written from the source as it is now, passes the checks; drills on a changed law's article are written again from the new text in place. Staff only, and each rewrite needs their passkey's approval.",
      operationId: "createReviewFlagRewrite",
      requestBody: jsonBody(reviewFlagRewriteRequestSchema, false),
      requestParams: { path: reviewFlagPathParamsSchema },
      responses: {
        "202": jsonResponse(reviewFlagRewriteSchema, "The rewrite started"),
        ...authenticatedResourceErrors,
        ...staffApprovalResponses,
      },
      summary: "Rewrite flagged content now (admins)",
    },
  },
};
