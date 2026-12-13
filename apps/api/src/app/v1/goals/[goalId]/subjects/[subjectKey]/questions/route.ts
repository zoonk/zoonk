import { goalSubjectPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { tutorQuestionRoutes } from "@/lib/tutor-question-routes";

const routes = tutorQuestionRoutes({
  pathSchema: goalSubjectPathParamsSchema,
  route: "/v1/goals/[goalId]/subjects/[subjectKey]/questions",
  toTarget: ({ goalId, subjectKey }) => ({ goalId, kind: "subject", subjectKey }),
});

export const GET = routes.GET;
export const POST = routes.POST;
