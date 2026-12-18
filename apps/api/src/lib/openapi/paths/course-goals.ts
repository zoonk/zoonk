import { coursePathStartInputSchema } from "@zoonk/core/goals/course-start-contract";
import { goalStartResponseSchema } from "../schemas/goals";
import { coursePathParamsSchema } from "../schemas/paths";
import { targetDateOutOfRangeResponse } from "../schemas/plan-errors";
import {
  guestRefusalResponse,
  notFoundResponse,
  tooManyRequestsResponse,
  unauthorizedResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { AUTHENTICATED_SECURITY } from "../security";

export const courseGoalPaths = {
  "/courses/{courseId}/goals": {
    post: {
      description:
        "Starts a public course or the learner’s own course as a goal. Its published outline sets the order of lessons. A chapter start begins at that chapter and skips level selection. The linked exam supplies the date when available, or the learner can send its date in targetDate. The existing goal is returned on a repeated start. A new goal’s preparation run is available on its onboarding view.",
      operationId: "startCourseGoal",
      requestBody: {
        content: {
          "application/json": {
            schema: coursePathStartInputSchema.meta({ id: "CourseGoalStartInput" }),
          },
        },
        required: true,
      },
      requestParams: { path: coursePathParamsSchema },
      responses: {
        "200": {
          content: { "application/json": { schema: goalStartResponseSchema } },
          description: "The learner's goal already on this course",
        },
        "201": {
          content: { "application/json": { schema: goalStartResponseSchema } },
          description: "The new goal",
        },
        "400": validationErrorResponse,
        "401": unauthorizedResponse,
        "403": guestRefusalResponse,
        "404": notFoundResponse,
        "422": targetDateOutOfRangeResponse,
        "429": tooManyRequestsResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Start a course as a goal",
      tags: ["Goals"],
    },
  },
};
