import { writingAttemptSchema } from "@zoonk/core/exams/essays/essay-contract";
import {
  saveWritingDraftSchema,
  writingResultSchema,
  writingStartInputSchema,
  writingStartSchema,
} from "@zoonk/core/exams/essays/writing-contract";
import { writtenTestShapeSchema } from "@zoonk/core/exams/mocks/mock-contract";
import {
  codeRunPhaseSchema,
  codeRunResultSchema,
} from "@zoonk/core/library/activities/programs/sandbox-contract";
import {
  codeRunnerLanguageSchema,
  codeTracerLanguageSchema,
} from "@zoonk/core/library/activities/templates/computing";
import {
  type CreateDocumentOptions,
  type ZodOpenApiOperationObject,
  type ZodOpenApiPathItemObject,
  type ZodOpenApiPathsObject,
  type ZodOpenApiVersion,
  createDocument,
} from "zod-openapi";
import { accountPaths } from "./paths/account";
import { activityHintPaths } from "./paths/activity-hints";
import { appAttestPaths } from "./paths/app-attest";
import { baseMapPaths } from "./paths/base-maps";
import { buddyTeachingPaths } from "./paths/buddy-teaching";
import { catalogPaths } from "./paths/catalog";
import { catalogResourcePaths } from "./paths/catalog-resources";
import { certificatePaths } from "./paths/certificates";
import { checkpointPaths } from "./paths/checkpoints";
import { codeLanguagePaths } from "./paths/code-languages";
import { codeRunPaths } from "./paths/code-runs";
import { completedLessonPaths } from "./paths/completed-lessons";
import { contentFixPaths } from "./paths/content-fixes";
import { contentGenerationPaths } from "./paths/content-generation";
import { countryPaths } from "./paths/countries";
import { courseGoalPaths } from "./paths/course-goals";
import { currentUserProgressPaths } from "./paths/current-user-progress";
import { exampleLinePaths } from "./paths/example-lines";
import { examPaths } from "./paths/exams";
import { feedbackPaths } from "./paths/feedback";
import { filePaths } from "./paths/files";
import { generationPaths } from "./paths/generations";
import { goalMapPaths } from "./paths/goal-maps";
import { goalNextPaths } from "./paths/goal-next";
import { goalPaths } from "./paths/goals";
import { guestPaths } from "./paths/guests";
import { howYouLearnPaths } from "./paths/how-you-learn";
import { instrumentWaitlistPaths } from "./paths/instrument-waitlist";
import { languagePaths } from "./paths/language";
import { languageConversationPaths } from "./paths/language-conversations";
import { languageGoalPaths } from "./paths/language-goal";
import { learnViewPaths } from "./paths/learn-views";
import { learnerProfilePaths } from "./paths/learner-profile";
import { learnerSummaryPaths } from "./paths/learner-summary";
import { lessonPresentationPaths } from "./paths/lesson-presentation";
import { lessonQuestionPaths } from "./paths/lesson-questions";
import { lessonRegenerationPaths } from "./paths/lesson-regenerations";
import { libraryLessonPaths } from "./paths/library-lessons";
import { libraryMindMapPaths, sharedMindMapPaths } from "./paths/library-mind-maps";
import { memoryPaths } from "./paths/memory";
import { milestonePaths } from "./paths/milestones";
import { mindMapPaths } from "./paths/mind-maps";
import { mistakePaths } from "./paths/mistakes";
import { mockSittingPaths } from "./paths/mock-sitting";
import { mockPaths } from "./paths/mocks";
import { onboardingPaths } from "./paths/onboarding";
import { onboardingMissionPaths } from "./paths/onboarding-missions";
import { ownMindMapPaths } from "./paths/own-mind-maps";
import { placementPaths } from "./paths/placement";
import { planAdvicePaths } from "./paths/plan-advice";
import { planChangedSincePaths } from "./paths/plan-changed-since";
import { planPreviewPaths } from "./paths/plan-previews";
import { planPaths } from "./paths/plans";
import { profileQuestionPaths } from "./paths/profile-questions";
import { pronunciationPaths } from "./paths/pronunciation";
import { researchSourcePaths } from "./paths/research-sources";
import { reviewFlagPaths } from "./paths/review-flags";
import { savedLessonPaths } from "./paths/saved-lessons";
import { sessionPaths } from "./paths/sessions";
import { situationPaths } from "./paths/situations";
import { skillOutlinePaths } from "./paths/skill-outlines";
import { speechClipPaths } from "./paths/speech-clips";
import { spokenTakePaths } from "./paths/spoken-takes";
import { staffPaths } from "./paths/staff";
import { studyReminderPaths } from "./paths/study-reminder";
import { studySessionPaths } from "./paths/study-sessions";
import { subscriptionPaths } from "./paths/subscriptions";
import { testOutPaths } from "./paths/test-outs";
import { todayPaths } from "./paths/today";
import { usernamePaths } from "./paths/usernames";
import { writingGradePaths } from "./paths/writing-grades";
import { writingPracticePaths } from "./paths/writing-practice";
import { internalErrorResponse } from "./schemas/responses";
import { writingPromptStepSchema } from "./schemas/workflows";
import { SECURITY_SCHEMES, createSecuritySchemes } from "./security";

function withInternalErrorResponse(
  operation: ZodOpenApiOperationObject,
): ZodOpenApiOperationObject {
  return { ...operation, responses: { ...operation.responses, "500": internalErrorResponse } };
}

function withInternalErrorResponsesForPath(
  pathItem: ZodOpenApiPathItemObject,
): ZodOpenApiPathItemObject {
  return {
    ...pathItem,
    ...(pathItem.get && { get: withInternalErrorResponse(pathItem.get) }),
    ...(pathItem.put && { put: withInternalErrorResponse(pathItem.put) }),
    ...(pathItem.post && { post: withInternalErrorResponse(pathItem.post) }),
    ...(pathItem.delete && { delete: withInternalErrorResponse(pathItem.delete) }),
    ...(pathItem.options && { options: withInternalErrorResponse(pathItem.options) }),
    ...(pathItem.head && { head: withInternalErrorResponse(pathItem.head) }),
    ...(pathItem.patch && { patch: withInternalErrorResponse(pathItem.patch) }),
    ...(pathItem.trace && { trace: withInternalErrorResponse(pathItem.trace) }),
  };
}

function withInternalErrorResponses(paths: ZodOpenApiPathsObject): ZodOpenApiPathsObject {
  return Object.fromEntries(
    Object.entries(paths).map(([path, pathItem]) => [
      path,
      path === "/auth/health" ? pathItem : withInternalErrorResponsesForPath(pathItem),
    ]),
  );
}

const paths = withInternalErrorResponses({
  ...accountPaths,
  ...profileQuestionPaths,
  ...appAttestPaths,
  ...catalogPaths,
  ...catalogResourcePaths,
  ...certificatePaths,
  ...checkpointPaths,
  ...baseMapPaths,
  ...codeLanguagePaths,
  ...codeRunPaths,
  ...completedLessonPaths,
  ...contentFixPaths,
  ...staffPaths,
  ...contentGenerationPaths,
  ...courseGoalPaths,
  ...countryPaths,
  ...examPaths,
  ...generationPaths,
  ...guestPaths,
  ...instrumentWaitlistPaths,
  ...languagePaths,
  ...languageGoalPaths,
  ...languageConversationPaths,
  ...pronunciationPaths,
  ...speechClipPaths,
  ...spokenTakePaths,
  ...learnerProfilePaths,
  ...howYouLearnPaths,
  ...learnerSummaryPaths,
  ...libraryLessonPaths,
  ...activityHintPaths,
  ...lessonRegenerationPaths,
  ...reviewFlagPaths,
  ...lessonPresentationPaths,
  ...lessonQuestionPaths,
  ...buddyTeachingPaths,
  ...currentUserProgressPaths,
  ...usernamePaths,
  ...feedbackPaths,
  ...filePaths,
  ...sessionPaths,
  ...exampleLinePaths,
  ...subscriptionPaths,
  ...learnViewPaths,
  ...placementPaths,
  ...testOutPaths,
  ...goalPaths,
  ...goalMapPaths,
  ...goalNextPaths,
  ...planPaths,
  ...planAdvicePaths,
  ...planChangedSincePaths,
  ...planPreviewPaths,
  ...memoryPaths,
  ...milestonePaths,
  ...mindMapPaths,
  ...libraryMindMapPaths,
  ...ownMindMapPaths,
  ...sharedMindMapPaths,
  ...savedLessonPaths,
  ...situationPaths,
  ...skillOutlinePaths,
  ...mistakePaths,
  ...mockPaths,
  ...mockSittingPaths,
  ...onboardingPaths,
  ...onboardingMissionPaths,
  ...researchSourcePaths,
  ...studyReminderPaths,
  ...studySessionPaths,
  ...todayPaths,
  ...writingGradePaths,
  ...writingPracticePaths,
});

function getDocumentOptions(openapi: ZodOpenApiVersion): CreateDocumentOptions {
  return {
    override: ({ jsonSchema, zodSchema }) => {
      if (zodSchema === codeRunnerLanguageSchema || zodSchema === codeTracerLanguageSchema) {
        delete jsonSchema.enum;
        Object.assign(jsonSchema, { type: "string" });
      }

      // OpenAPI 3.0 uses singular `example`.
      if (!openapi.startsWith("3.0.")) {
        return;
      }

      const example = jsonSchema.examples?.[0];

      if (example === undefined) {
        return;
      }

      Object.assign(jsonSchema, { example });
      delete jsonSchema.examples;
    },
  };
}

export function createOpenAPIDocument({
  cookieName,
  openapi,
}: {
  cookieName?: string;
  openapi: ZodOpenApiVersion;
}) {
  const securitySchemes = cookieName ? createSecuritySchemes({ cookieName }) : SECURITY_SCHEMES;

  const document = createDocument(
    {
      components: {
        schemas: {
          CodeRunPhase: codeRunPhaseSchema,
          CodeRunResult: codeRunResultSchema,
          SaveWritingDraft: saveWritingDraftSchema,
          WritingAttempt: writingAttemptSchema,
          WritingPromptStep: writingPromptStepSchema,
          WritingResult: writingResultSchema,
          WritingStart: writingStartSchema,
          WritingStartInput: writingStartInputSchema,
          WrittenTestShape: writtenTestShapeSchema,
        },
        securitySchemes,
      },
      info: {
        description: "API for the Zoonk learning platform",
        title: "Zoonk API",
        version: "1.0.0",
      },
      openapi,
      paths,
      servers: [{ description: "API v1", url: "/v1" }],
    },
    getDocumentOptions(openapi),
  );

  return document;
}
