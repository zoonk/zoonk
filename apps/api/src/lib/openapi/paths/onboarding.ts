import { onboardingMissionsResponseSchema } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import {
  goalUnderstandingInputSchema,
  onboardingAnswerInputSchema,
  startMaterialInputSchema,
} from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { pathOnboardingDraftEditSchema } from "@zoonk/core/view-models/onboarding/onboarding-draft-edit-contract";
import {
  onboardingDraftViewSchema,
  onboardingResumeSchema,
  startMaterialSchema,
} from "@zoonk/core/view-models/onboarding/onboarding-view-schemas";
import { releaseConfirmedSetupInputSchema } from "@zoonk/core/view-models/onboarding/path-onboarding-contract";
import { z } from "zod";
import {
  explanationResponseSchema,
  onboardingQuerySchema,
  onboardingResponseSchema,
} from "../schemas/onboarding";
import { goalPathParamsSchema, goalUnderstandingPathParamsSchema } from "../schemas/paths";
import {
  authenticatedErrors,
  authenticatedResourceErrors,
  conflictResponse,
  errorResponse,
  guestRefusalResponse,
  jsonBody,
  jsonResponse,
  notFoundResponse,
  paymentRequiredResponse,
  tooManyRequestsResponse,
  unauthorizedResponse,
} from "../schemas/responses";

const location = z.object({
  Location: z
    .string()
    .meta({ description: "The typed goal's URL: GET /goal-understandings/{understandingId}" }),
});

export const onboardingPaths = {
  "/goal-understandings": {
    post: {
      description:
        "Saves a goal typed in the learner's own words as a draft and starts reading it: goals to plan, each with a draft for POST /goals holding every fact the words already give (an exam's dates for the year named, from its stored notice with the source or estimated), a quick question for an explanation, an instrument, a declined goal, or a question to clarify the request. An answer in `answering` continues the owned draft with its words, material and earlier answers. An earlier answer (`turn`) may change while the draft still reads the question after it. A foreign or already answered draft returns 409, except the same answer sent again (`answer` and `turn`, with the same `goal`), which answers with the draft that answer made, as a retry after a lost response needs. Material sent in `sourceIds` is read together with the words, and the draft's main goal is created with it; when any id isn't one of the learner's uploads, it answers `MATERIAL_UNAVAILABLE` (422) with those ids in `details.sourceIds`, before anything is charged. The same words in the same language on the same day are understood at once (201) unless they name an exam, whose dates a run looks up, or come with material. Otherwise a run reads them (202): stream GET /generations/{generationId}/events for `readGoal`, `findExamDates` (only when the words name an exam), then `understandingReady`, and read the draft again. The same words, language and material sent again before their draft is understood answer with that draft (202): its run still reading them at no cost, or, when that run ended without finishing, a new run counted like a retry, so a retry after a lost response or a second tab reads them once. A run is one of the learner's small AI calls: a refusal is `SLOW_DOWN` (429) or `USAGE_LIMIT_REACHED` with `details.limit` (403 asks a guest to sign up, 402 a free learner to subscribe, 429 Plus to come back later). Guests can call it.",
      operationId: "createGoalUnderstanding",
      requestBody: jsonBody(goalUnderstandingInputSchema),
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
        ...authenticatedErrors,
        "402": errorResponse("The free plan's small AI calls are used up for now"),
        "403": guestRefusalResponse,
        "409": conflictResponse,
        "422": errorResponse(
          "`MATERIAL_UNAVAILABLE`: ids in `sourceIds` name none of the learner's uploads, listed in `details.sourceIds`. Nothing is saved or charged",
        ),
        "429": tooManyRequestsResponse,
      },
      summary: "Understand a typed goal",
    },
  },
  "/goal-understandings/{understandingId}": {
    get: {
      description:
        "A typed goal as it stands: `understanding` while a run reads it (follow `generationId`), `understood` with the learner's fixes, or `failed` (start it again). `goalId` is the main goal created from it once confirmed. Only its learner can read it.",
      operationId: "getGoalUnderstanding",
      requestParams: { path: goalUnderstandingPathParamsSchema },
      responses: {
        "200": jsonResponse(onboardingDraftViewSchema, "The typed goal"),
        ...authenticatedResourceErrors,
      },
      summary: "Get a goal understanding",
    },
    patch: {
      description:
        "One fix on the \"Here's what we understood\" card, recomputing the fields that depend on it: the learner's own date (any full date, such as the notice's day it offers) replaces the exam's dates, and null brings them back; dates apply to exam goals. 409 while it's being read or once goals were created from it; 422 when the fix doesn't apply to that goal or its date is out of range. Fixing the words themselves is a new understanding.",
      operationId: "reviseGoalUnderstanding",
      requestBody: jsonBody(pathOnboardingDraftEditSchema),
      requestParams: { path: goalUnderstandingPathParamsSchema },
      responses: {
        "200": jsonResponse(onboardingDraftViewSchema, "The card with the fix"),
        ...authenticatedResourceErrors,
        "409": conflictResponse,
        "422": errorResponse(
          "UNPROCESSABLE_ENTITY when the card has no such goal; TARGET_DATE_OUT_OF_RANGE when the date is before the day after the learner's today in the draft's `timeZone` or after calendar day 3,650 from it, as POST /goals refuses it. Nothing was saved; details give the nearest accepted date.",
        ),
      },
      summary: "Fix a goal understanding",
    },
  },
  "/goal-understandings/{understandingId}/generations": {
    post: {
      description:
        "Starts reading a saved typed goal, or reads it again after its run failed or couldn't start. A run still reading it is followed instead (202 with its `generationId`), and a goal already understood needs none (200). Reading it again is one of the learner's small AI calls, counted once for retries of the same run sent together: a refusal is `SLOW_DOWN` (429) or `USAGE_LIMIT_REACHED` (403 for a guest, 402 for a free learner, 429 for Plus).",
      operationId: "createGoalUnderstandingGeneration",
      requestParams: { path: goalUnderstandingPathParamsSchema },
      responses: {
        "200": jsonResponse(onboardingDraftViewSchema, "Already understood"),
        "202": jsonResponse(onboardingDraftViewSchema, "A run is reading it"),
        ...authenticatedErrors,
        "402": errorResponse("The free plan's small AI calls are used up for now"),
        "403": guestRefusalResponse,
        "404": notFoundResponse,
        "429": tooManyRequestsResponse,
      },
      summary: "Read a goal understanding",
    },
  },
  "/goal-understandings/{understandingId}/release": {
    post: {
      description:
        "Reopens a confirmed draft for corrections. Archives all its goals together only if the supplied IDs still match the entire active setup, no plan was revealed and the learner can start a replacement. Past usage still counts.",
      operationId: "releaseConfirmedSetup",
      requestBody: jsonBody(releaseConfirmedSetupInputSchema),
      requestParams: { path: goalUnderstandingPathParamsSchema },
      responses: {
        "204": { description: "The draft can be edited again" },
        ...authenticatedErrors,
        "402": paymentRequiredResponse,
        "403": guestRefusalResponse,
        "409": conflictResponse,
        "429": tooManyRequestsResponse,
      },
      summary: "Reopen a confirmed goal for editing",
    },
  },
  "/goals/{goalId}/explanation": {
    get: {
      description:
        "A quick explanation for one of the learner's questions: the story screens and one check, the \"Now you know\" recap and \"Want to go further?\" into the subject's Overview course. `preparing` while it's being written; ask again until it's `ready`, or `declined` for a question it won't answer.",
      operationId: "getExplanation",
      requestParams: { path: goalPathParamsSchema },
      responses: {
        ...authenticatedResourceErrors,
        "200": jsonResponse(explanationResponseSchema, "The explanation"),
      },
      summary: "Get a quick explanation",
    },
  },
  "/goals/{goalId}/onboarding": {
    get: {
      description:
        "The rest of a new goal's setup: on a first goal the buddy, then the questions the goal can't be planned without (`required`, no skip), then the optional ones the typed goal didn't answer, one per screen, About you, the level test and the plan. `guide` describes the way to the plan for the overview. Once the learner starts the goal's first lesson or puts the questions off (the answer `questionsLater`), only the required steps and the plan are left unless `tailor=true`.",
      operationId: "getOnboarding",
      requestParams: { path: goalPathParamsSchema, query: onboardingQuerySchema },
      responses: {
        ...authenticatedResourceErrors,
        "200": jsonResponse(onboardingResponseSchema, "The screens still ahead"),
      },
      summary: "Get a goal's onboarding",
    },
  },
  "/goals/{goalId}/onboarding/answers": {
    post: {
      description:
        "Saves an answer and returns the remaining setup, as GET with the same `tailor` does. An exam date can be null when it is unknown. An `examChoice` naming an option the goal's exam doesn't offer, such as one from the notice the goal read before research moved it to another, saves nothing, and the setup returned carries the exam's current `examChoices`. A language goal that names a certificate can move to an exam goal, in which case the response carries the new goal. Changing an exam's country or job again can start research the learner's allowance pays for: a refusal is `USAGE_LIMIT_REACHED` with `details.limit`, `SIGN_UP_REQUIRED` or `SLOW_DOWN`, and the earlier answer stays.",
      operationId: "answerOnboardingQuestion",
      requestBody: jsonBody(onboardingAnswerInputSchema),
      requestParams: { path: goalPathParamsSchema, query: onboardingQuerySchema },
      responses: {
        ...authenticatedResourceErrors,
        "200": jsonResponse(onboardingResponseSchema, "The screens still ahead"),
        "402": paymentRequiredResponse,
        "403": guestRefusalResponse,
        "422": errorResponse("The answer cannot be applied to this goal"),
        "429": tooManyRequestsResponse,
      },
      summary: "Answer an onboarding question",
    },
  },
  "/goals/{goalId}/plan-reveal/views": {
    post: {
      description:
        "Records that the learner pressed the plan reveal's action (Start, or Continue after their first lesson), which ends the goal's onboarding: its `planRevealed` turns true, `GET /me/onboarding-resume` stops bringing it back and Learn stops answering `preparing`. It also makes the goal the learner's active goal, so Learn and a step opened from the reveal are this goal's. Send it before opening Learn or a step. Pressing it again keeps the first time. It checks the onboarding step \"See your plan\".",
      operationId: "markPlanRevealed",
      requestParams: { path: goalPathParamsSchema },
      responses: {
        ...authenticatedResourceErrors,
        "200": jsonResponse(
          onboardingMissionsResponseSchema,
          "Recorded; the onboarding missions after it, `finished` naming those the first press finished",
        ),
      },
      summary: "Mark the plan reveal as seen",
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
      summary: "Get where to continue",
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
      summary: "Get material for an unsent goal",
    },
    put: {
      description:
        "Replaces the signed-in learner's list with existing uploads. Repeated ids count once. A stale revision or an unavailable upload leaves the list unchanged.",
      operationId: "saveStartMaterial",
      requestBody: jsonBody(startMaterialInputSchema),
      responses: {
        "200": jsonResponse(startMaterialSchema, "The saved material and its new revision"),
        ...authenticatedErrors,
        "409": errorResponse("The material changed since this revision"),
        "422": errorResponse(
          "MATERIAL_UNAVAILABLE when an id no longer names one of the learner's uploads",
        ),
      },
      summary: "Save material for an unsent goal",
    },
  },
};
