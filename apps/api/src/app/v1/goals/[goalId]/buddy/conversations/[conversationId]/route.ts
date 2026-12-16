import { accessError, errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { goalBuddyConversationPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams } from "@/lib/request-input";
import { deleteBuddyConversation } from "@zoonk/core/lesson-questions/delete-buddy-conversation";

async function removeConversation(_request: Request, context: { params: Promise<unknown> }) {
  const params = await readPathParams(context, goalBuddyConversationPathParamsSchema);
  const result = await deleteBuddyConversation(params);

  if (result.status === "deleted") {
    return new Response(null, { status: 204 });
  }

  if (result.status === "conflict") {
    return errors.conflict("An answer is still in progress");
  }

  return accessError(result.status);
}

export const DELETE = withApiErrorBoundary(
  "/v1/goals/[goalId]/buddy/conversations/[conversationId]",
  removeConversation,
);
