import { coursePathEstimateResponseSchema } from "../schemas/course-estimates";
import { coursePathParamsSchema } from "../schemas/paths";
import { validationErrorResponse } from "../schemas/responses";
import { PUBLIC_SECURITY } from "../security";

export const courseEstimatePaths = {
  "/courses/{courseId}/estimate": {
    get: {
      description:
        "Counts the lessons in a published public course and each of its chapters. Returns null when the course is unavailable or has no lessons.",
      operationId: "estimateCoursePlan",
      requestParams: { path: coursePathParamsSchema },
      responses: {
        "200": {
          content: { "application/json": { schema: coursePathEstimateResponseSchema } },
          description: "The course plan estimate, or null when no public outline is estimable",
        },
        "400": validationErrorResponse,
      },
      security: PUBLIC_SECURITY,
      summary: "Estimate a course plan",
      tags: ["Courses"],
    },
  },
};
