import { goalBuddyConversationPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { tutorQuestionRoutes } from "@/lib/tutor-question-routes";

const routes = tutorQuestionRoutes({
  pathSchema: goalBuddyConversationPathParamsSchema,
  route: "/v1/goals/[goalId]/buddy/conversations/[conversationId]/questions",
  toTarget: ({ conversationId, goalId }) => ({ conversationId, goalId, kind: "plan" }),
});

export const { GET, POST } = routes;
