import { studySessionTimeZoneInputSchema } from "@zoonk/core/sessions/contract";
import {
  goalUnderstandingInputSchema,
  onboardingAnswerInputSchema,
} from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { onboardingDraftEditSchema } from "@zoonk/core/view-models/onboarding/onboarding-draft-edit-contract";
import { onboardingViewSchema } from "@zoonk/core/view-models/onboarding/onboarding-view-schema";
import {
  onboardingDraftViewSchema,
  onboardingResumeSchema,
} from "@zoonk/core/view-models/onboarding/onboarding-view-schemas";
import { z } from "zod";
import { explanationResponseSchema } from "../schemas/onboarding";
import { goalPathParamsSchema, goalUnderstandingPathParamsSchema } from "../schemas/paths";
import {
  conflictResponse,
  guestRefusalResponse,
  notFoundResponse,
  paymentRequiredResponse,
  tooManyRequestsResponse,
  unauthorizedResponse,
  unprocessableEntityResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { planRevealTodayResponseSchema } from "../schemas/study-day";
import { AUTHENTICATED_SECURITY } from "../security";

const location = z.object({
  Location: z
    .string()
    .meta({ description: "The typed goal's URL: GET /goal-understandings/{understandingId}" }),
});

const goalErrors = {
  "400": validationErrorResponse,
  "401": unauthorizedResponse,
  "404": notFoundResponse,
} as const;

export const onboardingPaths = {
  "/goal-understandings": {
    post: {
      description:
        "Saves a goal typed in the learner's own words as a draft and starts reading it: goals to plan, each with a draft for POST /goals holding every fact the words already give (an exam's dates for the year named, from its stored notice with the source or estimated), a quick question for an explanation, an instrument, or something unsafe or too vague. Material sent in `sourceIds` is read together with the words, and the draft's main goal is created with it; when any id isn't one of the learner's uploads, it answers `MATERIAL_UNAVAILABLE` (422) with those ids in `details.sourceIds`, before anything is charged. The same words in the same language on the same day are understood at once (201) unless they name an exam, whose dates a run looks up, or come with material. Otherwise a run reads them (202): stream GET /generations/{generationId}/events for `readGoal`, `findExamDates` (only when the words name an exam), then `understandingReady`, and read the draft again. The same words, language and material sent again before their draft is understood answer with that draft (202): its run still reading them at no cost, or, when that run ended without finishing, a new run counted like a retry, so a retry after a lost response or a second tab reads them once. A run is one of the learner's small AI calls: a refusal is `SLOW_DOWN` (429) or `USAGE_LIMIT_REACHED` with `details.limit` (403 asks a guest to sign up, 402 a free learner to subscribe, 429 Plus to come back later). Guests can call it.",
      operationId: "createGoalUnderstanding",
      requestBody: {
        content: { "application/json": { schema: goalUnderstandingInputSchema } },
        required: true,
      },
      responses: {
        "201": {
          content: { "application/json": { schema: onboardingDraftViewSchema } },
          description: "Understood at once",
          headers: location,
        },
        "202": {
          content: { "application/json": { schema: onboardingDraftViewSchema } },
          description: "Saved; a run is reading it",
          headers: location,
        },
        "400": validationErrorResponse,
        "401": unauthorizedResponse,
        "402": {
          ...paymentRequiredResponse,
          description: "The free plan's small AI calls are used up for now",
        },
        "403": guestRefusalResponse,
        "422": {
          ...unprocessableEntityResponse,
          description:
            "`MATERIAL_UNAVAILABLE`: ids in `sourceIds` name none of the learner's uploads, listed in `details.sourceIds`. Nothing is saved or charged",
        },
        "429": tooManyRequestsResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Understand a typed goal",
      tags: ["Onboarding"],
    },
  },
  "/goal-understandings/{understandingId}": {
    get: {
      description:
        "A typed goal as it stands: `understanding` while a run reads it (follow `generationId`), `understood` with the learner's fixes, or `failed` (start it again). `goalId` is the main goal created from it once confirmed. Only its learner can read it.",
      operationId: "getGoalUnderstanding",
      requestParams: { path: goalUnderstandingPathParamsSchema },
      responses: {
        "200": {
          content: { "application/json": { schema: onboardingDraftViewSchema } },
          description: "The typed goal",
        },
        "400": validationErrorResponse,
        "401": unauthorizedResponse,
        "404": notFoundResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Get a goal understanding",
      tags: ["Onboarding"],
    },
    patch: {
      description:
        "One fix on the \"Here's what we understood\" card, recomputing the fields that depend on it: the learner's own date (any full date, such as the notice's day it offers) replaces the exam's dates, and null brings them back; a study time replaces the time the words gave. 409 while it's being read or once goals were created from it; 422 when the fix doesn't apply to that goal or its date is out of range. Fixing the words themselves is a new understanding.",
      operationId: "reviseGoalUnderstanding",
      requestBody: {
        content: { "application/json": { schema: onboardingDraftEditSchema } },
        required: true,
      },
      requestParams: { path: goalUnderstandingPathParamsSchema },
      responses: {
        "200": {
          content: { "application/json": { schema: onboardingDraftViewSchema } },
          description: "The card with the fix",
        },
        "400": validationErrorResponse,
        "401": unauthorizedResponse,
        "404": notFoundResponse,
        "409": conflictResponse,
        "422": {
          ...unprocessableEntityResponse,
          description:
            "UNPROCESSABLE_ENTITY when the card has no such goal; TARGET_DATE_OUT_OF_RANGE when the date is before the day after the learner's today in the draft's `timeZone` or after calendar day 3,650 from it, as POST /goals refuses it. Nothing was saved; details give the nearest accepted date.",
        },
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Fix a goal understanding",
      tags: ["Onboarding"],
    },
  },
  "/goal-understandings/{understandingId}/generations": {
    post: {
      description:
        "Starts reading a saved typed goal, or reads it again after its run failed or couldn't start. A run still reading it is followed instead (202 with its `generationId`), and a goal already understood needs none (200). Reading it again is one of the learner's small AI calls, counted once for retries of the same run sent together: a refusal is `SLOW_DOWN` (429) or `USAGE_LIMIT_REACHED` (403 for a guest, 402 for a free learner, 429 for Plus).",
      operationId: "createGoalUnderstandingGeneration",
      requestParams: { path: goalUnderstandingPathParamsSchema },
      responses: {
        "200": {
          content: { "application/json": { schema: onboardingDraftViewSchema } },
          description: "Already understood",
        },
        "202": {
          content: { "application/json": { schema: onboardingDraftViewSchema } },
          description: "A run is reading it",
        },
        "400": validationErrorResponse,
        "401": unauthorizedResponse,
        "402": {
          ...paymentRequiredResponse,
          description: "The free plan's small AI calls are used up for now",
        },
        "403": guestRefusalResponse,
        "404": notFoundResponse,
        "429": tooManyRequestsResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Read a goal understanding",
      tags: ["Onboarding"],
    },
  },
  "/goals/{goalId}/explanation": {
    get: {
      description:
        "A quick explanation for one of the learner's questions: the story screens and one check, the \"Now you know\" recap and \"Want to go further?\" into the subject's Overview course. `preparing` while it's being written; ask again until it's `ready`.",
      operationId: "getExplanation",
      requestParams: { path: goalPathParamsSchema },
      responses: {
        ...goalErrors,
        "200": {
          content: { "application/json": { schema: explanationResponseSchema } },
          description: "The explanation",
        },
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Get a quick explanation",
      tags: ["Onboarding"],
    },
  },
  "/goals/{goalId}/onboarding": {
    get: {
      description:
        "The rest of onboarding for a new goal: only the questions the typed goal didn't answer, one per screen, then the age and buddy when needed, placement and the plan.",
      operationId: "getOnboarding",
      requestParams: { path: goalPathParamsSchema },
      responses: {
        ...goalErrors,
        "200": {
          content: { "application/json": { schema: onboardingViewSchema } },
          description: "The screens still ahead",
        },
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Get a goal's onboarding",
      tags: ["Onboarding"],
    },
  },
  "/goals/{goalId}/onboarding/answers": {
    post: {
      description:
        "Saves one onboarding answer and returns the screens still ahead. A placement answer with an attempt id requires a finished placement part. Skippable questions take null and are never asked again. The schedule re-plans, splits the day's time between goals typed together and starts writing the lessons and outlines the first days now hold, as `POST /goals/{goalId}/lesson-preparations` does. The buddy goes to the learner's profile. A language goal whose reason names a language certificate (IELTS, DELE, Celpe-Bras…) moves to an exam goal for it, whose research and curriculum start: the response is then that goal's onboarding (`goal.id` changes), and the next answers go to it.",
      operationId: "answerOnboardingQuestion",
      requestBody: {
        content: { "application/json": { schema: onboardingAnswerInputSchema } },
        required: true,
      },
      requestParams: { path: goalPathParamsSchema },
      responses: {
        ...goalErrors,
        "200": {
          content: { "application/json": { schema: onboardingViewSchema } },
          description: "The screens still ahead",
        },
        "422": {
          ...unprocessableEntityResponse,
          description:
            "The answer can't be applied to the goal. A schedule whose dailyMinutes or weekendMinutes is shorter than the goals typed together need, at least 5 minutes each, gets `DAY_TOO_SHORT` with `details.minutes`, the least it takes, and `details.goals`, how many goals share it",
        },
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Answer an onboarding question",
      tags: ["Onboarding"],
    },
  },
  "/goals/{goalId}/plan-reveal/today": {
    get: {
      description:
        "The day the plan reveal's Start opens, read before the learner has seen their plan: `today` is the day Today will show, the same `StudyDay` as `GET /today`'s `session`, its lessons, review and practice included. It answers like `GET /today` otherwise: `PLAN_NOT_READY` while the plan is built or questions are left, 404 for a goal that isn't the learner's. Read-only: it never creates or settles the day; the learner opens it through `POST /goals/{goalId}/study-sessions` after Start.",
      operationId: "getPlanRevealToday",
      requestParams: { path: goalPathParamsSchema, query: studySessionTimeZoneInputSchema },
      responses: {
        ...goalErrors,
        "200": {
          content: { "application/json": { schema: planRevealTodayResponseSchema } },
          description: "The day Today will show",
        },
        "409": {
          ...conflictResponse,
          description:
            "The goal is paused, completed or archived, or its plan isn't ready (`PLAN_NOT_READY`, with the goal in `details`), as `GET /today` answers",
        },
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Get the plan reveal's Today",
      tags: ["Onboarding"],
    },
  },
  "/goals/{goalId}/plan-reveal/views": {
    post: {
      description:
        "Records that the learner pressed the plan reveal's action (Start, or Continue after their first lesson), which ends the goal's onboarding: its `planRevealed` turns true, `GET /me/onboarding-resume` stops bringing it back and Today stops answering `preparing`. It also makes the goal the learner's active goal, so Today and a step opened from the reveal are this goal's. Send it before opening Today or a step. Pressing it again keeps the first time.",
      operationId: "markPlanRevealed",
      requestParams: { path: goalPathParamsSchema },
      responses: { ...goalErrors, "204": { description: "Recorded" } },
      security: AUTHENTICATED_SECURITY,
      summary: "Mark the plan reveal as seen",
      tags: ["Onboarding"],
    },
  },
  "/me/onboarding-resume": {
    get: {
      description:
        "What a returning learner (guests included) should continue: a goal they typed but haven't confirmed (`draft`), their newest goal while its onboarding isn't over (`goal`): questions are left or they haven't pressed its plan reveal's action (`planRevealed`), or their day when they have an active goal (`today`). `resume` is null when there's nothing to continue.",
      operationId: "getOnboardingResume",
      responses: {
        "200": {
          content: { "application/json": { schema: onboardingResumeSchema } },
          description: "Where to continue",
        },
        "401": unauthorizedResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Get where to continue",
      tags: ["Onboarding"],
    },
  },
};
