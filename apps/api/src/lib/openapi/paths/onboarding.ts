import { onboardingMissionsResponseSchema } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import {
  goalUnderstandingInputSchema,
  startMaterialInputSchema,
} from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { pathOnboardingDraftEditSchema } from "@zoonk/core/view-models/onboarding/onboarding-draft-edit-contract";
import {
  onboardingResumeSchema,
  pathOnboardingDraftViewSchema,
  startMaterialSchema,
} from "@zoonk/core/view-models/onboarding/onboarding-view-schemas";
import {
  pathOnboardingAnswerInputSchema,
  releaseConfirmedSetupInputSchema,
} from "@zoonk/core/view-models/onboarding/path-onboarding-contract";
import { z } from "zod";
import {
  explanationResponseSchema,
  onboardingQuerySchema,
  onboardingResponseSchema,
} from "../schemas/onboarding";
import { goalPathParamsSchema, goalUnderstandingPathParamsSchema } from "../schemas/paths";
import {
  conflictResponse,
  guestRefusalResponse,
  jsonResponse,
  notFoundResponse,
  paymentRequiredResponse,
  tooManyRequestsResponse,
  unauthorizedResponse,
  unprocessableEntityResponse,
  validationErrorResponse,
} from "../schemas/responses";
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
        "Saves a goal typed in the learner's own words as a draft and starts reading it: goals to plan, each with a draft for POST /goals holding every fact the words already give (an exam's dates for the year named, from its stored notice with the source or estimated), a quick question for an explanation, an instrument, a declined goal, or a question to clarify the request. An answer in `answering` continues the owned draft with its words, material and earlier answers. An earlier answer (`turn`) may change while the draft still reads the question after it. A foreign or already answered draft returns 409, except the same answer sent again (`answer` and `turn`, with the same `goal`), which answers with the draft that answer made, as a retry after a lost response needs. Material sent in `sourceIds` is read together with the words, and the draft's main goal is created with it; when any id isn't one of the learner's uploads, it answers `MATERIAL_UNAVAILABLE` (422) with those ids in `details.sourceIds`, before anything is charged. The same words in the same language on the same day are understood at once (201) unless they name an exam, whose dates a run looks up, or come with material. Otherwise a run reads them (202): stream GET /generations/{generationId}/events for `readGoal`, `findExamDates` (only when the words name an exam), then `understandingReady`, and read the draft again. The same words, language and material sent again before their draft is understood answer with that draft (202): its run still reading them at no cost, or, when that run ended without finishing, a new run counted like a retry, so a retry after a lost response or a second tab reads them once. A run is one of the learner's small AI calls: a refusal is `SLOW_DOWN` (429) or `USAGE_LIMIT_REACHED` with `details.limit` (403 asks a guest to sign up, 402 a free learner to subscribe, 429 Plus to come back later). Guests can call it.",
      operationId: "createGoalUnderstanding",
      requestBody: {
        content: { "application/json": { schema: goalUnderstandingInputSchema } },
        required: true,
      },
      responses: {
        "201": {
          content: { "application/json": { schema: pathOnboardingDraftViewSchema } },
          description: "Understood at once",
          headers: location,
        },
        "202": {
          content: { "application/json": { schema: pathOnboardingDraftViewSchema } },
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
        "409": conflictResponse,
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
        "200": jsonResponse(pathOnboardingDraftViewSchema, "The typed goal"),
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
        "One fix on the \"Here's what we understood\" card, recomputing the fields that depend on it: the learner's own date (any full date, such as the notice's day it offers) replaces the exam's dates, and null brings them back; dates apply to exam goals. 409 while it's being read or once goals were created from it; 422 when the fix doesn't apply to that goal or its date is out of range. Fixing the words themselves is a new understanding.",
      operationId: "reviseGoalUnderstanding",
      requestBody: {
        content: { "application/json": { schema: pathOnboardingDraftEditSchema } },
        required: true,
      },
      requestParams: { path: goalUnderstandingPathParamsSchema },
      responses: {
        "200": jsonResponse(pathOnboardingDraftViewSchema, "The card with the fix"),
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
        "200": jsonResponse(pathOnboardingDraftViewSchema, "Already understood"),
        "202": jsonResponse(pathOnboardingDraftViewSchema, "A run is reading it"),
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
  "/goal-understandings/{understandingId}/release": {
    post: {
      description:
        "Reopens a confirmed draft for corrections. Archives all its goals together only if the supplied IDs still match the entire active setup, no plan was revealed and the learner can start a replacement. Past usage still counts.",
      operationId: "releaseConfirmedSetup",
      requestBody: {
        content: { "application/json": { schema: releaseConfirmedSetupInputSchema } },
        required: true,
      },
      requestParams: { path: goalUnderstandingPathParamsSchema },
      responses: {
        "204": { description: "The draft can be edited again" },
        "400": validationErrorResponse,
        "401": unauthorizedResponse,
        "402": paymentRequiredResponse,
        "403": guestRefusalResponse,
        "409": conflictResponse,
        "429": tooManyRequestsResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Reopen a confirmed goal for editing",
      tags: ["Onboarding"],
    },
  },
  "/goals/{goalId}/explanation": {
    get: {
      description:
        "A quick explanation for one of the learner's questions: the story screens and one check, the \"Now you know\" recap and \"Want to go further?\" into the subject's Overview course. `preparing` while it's being written; ask again until it's `ready`, or `declined` for a question it won't answer.",
      operationId: "getExplanation",
      requestParams: { path: goalPathParamsSchema },
      responses: {
        ...goalErrors,
        "200": jsonResponse(explanationResponseSchema, "The explanation"),
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Get a quick explanation",
      tags: ["Onboarding"],
    },
  },
  "/goals/{goalId}/onboarding": {
    get: {
      description:
        "The rest of a new goal's setup: on a first goal the buddy, then the questions the goal can't be planned without (`required`, no skip), then the optional ones the typed goal didn't answer, one per screen, About you, the level test and the plan. `guide` describes the way to the plan for the overview. Once the learner starts the goal's first lesson or puts the questions off (the answer `questionsLater`), only the required steps and the plan are left unless `tailor=true`.",
      operationId: "getOnboarding",
      requestParams: { path: goalPathParamsSchema, query: onboardingQuerySchema },
      responses: {
        ...goalErrors,
        "200": jsonResponse(onboardingResponseSchema, "The screens still ahead"),
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Get a goal's onboarding",
      tags: ["Onboarding"],
    },
  },
  "/goals/{goalId}/onboarding/answers": {
    post: {
      description:
        "Saves an answer and returns the remaining setup, as GET with the same `tailor` does. An exam date can be null when it is unknown. A language goal that names a certificate can move to an exam goal, in which case the response carries the new goal.",
      operationId: "answerOnboardingQuestion",
      requestBody: {
        content: { "application/json": { schema: pathOnboardingAnswerInputSchema } },
        required: true,
      },
      requestParams: { path: goalPathParamsSchema, query: onboardingQuerySchema },
      responses: {
        ...goalErrors,
        "200": jsonResponse(onboardingResponseSchema, "The screens still ahead"),
        "422": {
          ...unprocessableEntityResponse,
          description: "The answer cannot be applied to this goal",
        },
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Answer an onboarding question",
      tags: ["Onboarding"],
    },
  },
  "/goals/{goalId}/plan-reveal/views": {
    post: {
      description:
        "Records that the learner pressed the plan reveal's action (Start, or Continue after their first lesson), which ends the goal's onboarding: its `planRevealed` turns true, `GET /me/onboarding-resume` stops bringing it back and Today stops answering `preparing`. It also makes the goal the learner's active goal, so Today and a step opened from the reveal are this goal's. Send it before opening Today or a step. Pressing it again keeps the first time. It checks the onboarding step \"See your plan\".",
      operationId: "markPlanRevealed",
      requestParams: { path: goalPathParamsSchema },
      responses: {
        ...goalErrors,
        "200": jsonResponse(
          onboardingMissionsResponseSchema,
          "Recorded; the onboarding missions after it, `finished` naming those the first press finished",
        ),
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Mark the plan reveal as seen",
      tags: ["Onboarding"],
    },
  },
  "/me/onboarding-resume": {
    get: {
      description:
        "What a returning learner (guests included) should continue: a goal they typed but haven't confirmed (`draft`), their newest goal until they press its plan reveal's action (`goal`, `planRevealed`), or their day when they have an active goal (`today`). `resume` is null when there's nothing to continue.",
      operationId: "getOnboardingResume",
      responses: {
        "200": jsonResponse(onboardingResumeSchema, "Where to continue"),
        "401": unauthorizedResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Get where to continue",
      tags: ["Onboarding"],
    },
  },
  "/onboarding/material": {
    get: {
      description:
        "The signed-in learner's uploads attached to an unsent goal, in order. Deleted uploads are omitted. Reading the list uses no upload allowance.",
      operationId: "getStartMaterial",
      responses: {
        "200": jsonResponse(startMaterialSchema, "The learner's current material"),
        "401": unauthorizedResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Get material for an unsent goal",
      tags: ["Onboarding"],
    },
    put: {
      description:
        "Replaces the signed-in learner's list with existing uploads. Repeated ids count once. A stale revision or an unavailable upload leaves the list unchanged.",
      operationId: "saveStartMaterial",
      requestBody: {
        content: { "application/json": { schema: startMaterialInputSchema } },
        required: true,
      },
      responses: {
        "200": jsonResponse(startMaterialSchema, "The saved material and its new revision"),
        "400": validationErrorResponse,
        "401": unauthorizedResponse,
        "409": { ...conflictResponse, description: "The material changed since this revision" },
        "422": {
          ...unprocessableEntityResponse,
          description:
            "MATERIAL_UNAVAILABLE when an id no longer names one of the learner's uploads",
        },
      },
      security: AUTHENTICATED_SECURITY,
      summary: "Save material for an unsent goal",
      tags: ["Onboarding"],
    },
  },
};
