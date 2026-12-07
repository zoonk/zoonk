import { languageConversationPathParamsSchema } from "@/lib/openapi/schemas/language";
import { tutorQuestionRoutes } from "@/lib/tutor-question-routes";

const routes = tutorQuestionRoutes({
  pathSchema: languageConversationPathParamsSchema,
  toTarget: ({ conversationId }) => ({ callId: conversationId, kind: "call" }),
});

export const GET = routes.GET;
export const POST = routes.POST;
