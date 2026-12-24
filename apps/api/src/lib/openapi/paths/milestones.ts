import { milestoneWinsQuerySchema } from "@zoonk/core/milestones/collection-contract";
import { buddyStatusInputSchema, weeklyRecapInputSchema } from "@zoonk/core/milestones/contract";
import { milestoneSchema } from "@zoonk/core/sessions/completion-contract";
import {
  buddyStatusResponseSchema,
  milestoneListResponseSchema,
  milestoneWinsResponseSchema,
  weeklyRecapResponseSchema,
} from "../schemas/milestones";
import { milestonePathParamsSchema } from "../schemas/paths";
import {
  authenticatedErrors,
  authenticatedResourceErrors,
  jsonResponse,
  unauthorizedResponse,
} from "../schemas/responses";

export const milestonePaths = {
  "/me/buddy": {
    get: {
      description:
        "The buddy's page: its Energy and whether it naps, is awake or glows, its stage and the Brain Power to the next one, today's missions, what it ate this week and the glasses. Learners without a saved choice get Zu with round glasses and picked false.",
      operationId: "getCurrentUserBuddy",
      requestParams: { query: buddyStatusInputSchema },
      responses: {
        "200": jsonResponse(buddyStatusResponseSchema, "The buddy's status"),
        ...authenticatedErrors,
      },
      summary: "Get the current learner's buddy",
    },
  },
  "/me/milestones": {
    get: {
      description:
        "The learner's worn, owned and offered glasses, the next available reward, the challenge wins trophy and the next unshown ceremony.",
      operationId: "listCurrentUserMilestones",
      responses: {
        "200": jsonResponse(milestoneListResponseSchema, "The learner's milestones"),
        "401": unauthorizedResponse,
      },
      summary: "List the current learner's milestones",
    },
  },
  "/me/milestones/wins": {
    get: {
      description: "Challenge wins newest first, up to 30 per page.",
      operationId: "listCurrentUserMilestoneWins",
      requestParams: { query: milestoneWinsQuerySchema },
      responses: {
        "200": jsonResponse(milestoneWinsResponseSchema, "The learner's challenge wins"),
        ...authenticatedErrors,
      },
      summary: "List the current learner's challenge wins",
    },
  },
  "/me/milestones/{milestoneId}/views": {
    post: {
      description:
        "Records that a milestone was celebrated, so it shows only once. Showing it again keeps the first time.",
      operationId: "createMilestoneView",
      requestParams: { path: milestonePathParamsSchema },
      responses: {
        "200": jsonResponse(milestoneSchema, "The milestone, marked as shown"),
        ...authenticatedResourceErrors,
      },
      summary: "Mark a milestone as shown",
    },
  },
  "/me/weekly-recap": {
    get: {
      description:
        "The week's logbook, for one goal or for everything the learner studied: days studied, minutes and questions against the learner's own previous week, the biggest turnaround and why, badges, what the buddy ate, stages completed and the next focus. By default it's the last finished week, until the current one is ready on Sunday.",
      operationId: "getCurrentUserWeeklyRecap",
      requestParams: { query: weeklyRecapInputSchema },
      responses: {
        "200": jsonResponse(weeklyRecapResponseSchema, "The week's recap"),
        ...authenticatedResourceErrors,
      },
      summary: "Get the current learner's weekly recap",
    },
  },
};
