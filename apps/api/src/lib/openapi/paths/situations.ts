import {
  explorationListQuerySchema,
  explorationListSchema,
  keepSituationRunSchema,
  saveExplorationInputSchema,
  saveSituationRuleSchema,
  situationWorldListSchema,
  situationWorldPathParamsSchema,
  situationWorldSchema,
} from "@zoonk/core/situations/contract";
import { goalPathParamsSchema } from "../schemas/paths";
import {
  notFoundResponse,
  unauthorizedResponse,
  unprocessableEntityResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { AUTHENTICATED_SECURITY } from "../security";

const accessErrors = {
  "400": validationErrorResponse,
  "401": unauthorizedResponse,
  "404": notFoundResponse,
} as const;

const worldResponse = {
  content: { "application/json": { schema: situationWorldSchema } },
  description: "The learner's world after the change",
};

const noWorldResponse = {
  description: "The situation belongs to no world, so nothing carries; nothing was stored",
};

const invalidRunResponse = {
  ...unprocessableEntityResponse,
  description:
    "The moves or the rule don't fit the situation: a beat, move or value it doesn't have",
};

export const situationPaths = {
  "/goals/{goalId}/explorations": {
    get: {
      description:
        "The learner's last values on these screens in this goal, so each reopens where they left it. Screens with none are left out.",
      operationId: "listExplorations",
      requestParams: { path: goalPathParamsSchema, query: explorationListQuerySchema },
      responses: {
        "200": {
          content: { "application/json": { schema: explorationListSchema } },
          description: "The saved values",
        },
        ...accessErrors,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "List exploration inputs",
      tags: ["Learner"],
    },
    put: {
      description:
        "Replaces what the learner last left on an explorable screen in this goal. Separate from answers: grading never reads it.",
      operationId: "saveExploration",
      requestBody: {
        content: { "application/json": { schema: saveExplorationInputSchema } },
        required: true,
      },
      requestParams: { path: goalPathParamsSchema },
      responses: { "204": { description: "Saved" }, ...accessErrors },
      security: AUTHENTICATED_SECURITY,
      summary: "Save exploration input",
      tags: ["Learner"],
    },
  },
  "/goals/{goalId}/worlds": {
    get: {
      description:
        "The learner's worlds in this goal: what their Decide situations carried, pending records, saved rules and kept decisions, most recently played first. A goal with no kept run has none.",
      operationId: "listSituationWorlds",
      requestParams: { path: goalPathParamsSchema },
      responses: {
        "200": {
          content: { "application/json": { schema: situationWorldListSchema } },
          description: "The goal's worlds",
        },
        ...accessErrors,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "List worlds",
      tags: ["Learner"],
    },
  },
  "/goals/{goalId}/worlds/kept-runs": {
    post: {
      description:
        "Keeps a run of a situation as the learner's: the server replays the moves on the world's carried values and stores what the situation carries. A first run is kept by default; a run from the way back replaces it. Never an answer.",
      operationId: "keepSituationRun",
      requestBody: {
        content: { "application/json": { schema: keepSituationRunSchema } },
        required: true,
      },
      requestParams: { path: goalPathParamsSchema },
      responses: {
        "200": worldResponse,
        "204": noWorldResponse,
        ...accessErrors,
        "422": invalidRunResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Keep a situation run",
      tags: ["Learner"],
    },
  },
  "/goals/{goalId}/worlds/rules": {
    post: {
      description:
        "Saves a rule the learner built from a situation's rule slot. A world keeps three at most, newest first; a rule for the same slot replaces the earlier one.",
      operationId: "saveSituationRule",
      requestBody: {
        content: { "application/json": { schema: saveSituationRuleSchema } },
        required: true,
      },
      requestParams: { path: goalPathParamsSchema },
      responses: {
        "200": worldResponse,
        "204": noWorldResponse,
        ...accessErrors,
        "422": invalidRunResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Save a situation rule",
      tags: ["Learner"],
    },
  },
  "/goals/{goalId}/worlds/{worldId}/restarts": {
    post: {
      description:
        "Starts the world over from its seeded state: carried values, pending records and kept decisions are cleared; saved rules stay.",
      operationId: "restartSituationWorld",
      requestParams: { path: situationWorldPathParamsSchema },
      responses: { "200": worldResponse, ...accessErrors },
      security: AUTHENTICATED_SECURITY,
      summary: "Restart a world",
      tags: ["Learner"],
    },
  },
};
