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
import { brandProductPaths } from "./paths/brand-products";
import { brandRequestPaths } from "./paths/brand-requests";
import { brandPaths } from "./paths/brands";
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
import { learnPaths } from "./paths/learn";
import { learnViewPaths } from "./paths/learn-views";
import { learnerProfilePaths } from "./paths/learner-profile";
import { learnerSummaryPaths } from "./paths/learner-summary";
import { lessonQuestionPaths } from "./paths/lesson-questions";
import { lessonRegenerationPaths } from "./paths/lesson-regenerations";
import { libraryLessonPaths } from "./paths/library-lessons";
import { libraryMindMapPaths, sharedMindMapPaths } from "./paths/library-mind-maps";
import { memoryPaths } from "./paths/memory";
import { messageLanguagePaths } from "./paths/message-language";
import { milestonePaths } from "./paths/milestones";
import { mindMapPaths } from "./paths/mind-maps";
import { mistakePaths } from "./paths/mistakes";
import { mockSittingPaths } from "./paths/mock-sitting";
import { mockPaths } from "./paths/mocks";
import { newsletterPaths } from "./paths/newsletter";
import { onboardingPaths } from "./paths/onboarding";
import { onboardingMissionPaths } from "./paths/onboarding-missions";
import { ownMindMapPaths } from "./paths/own-mind-maps";
import { ownPagePaths } from "./paths/own-page";
import { ownPagePublicationPaths } from "./paths/own-page-publication";
import { passkeyPaths } from "./paths/passkeys";
import { peoplePaths } from "./paths/people";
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
import { skillOutlinePaths } from "./paths/skill-outlines";
import { skillTestPaths } from "./paths/skill-tests";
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
import {
  codeRunEventSchema,
  generationEventSchema,
  studyReminderPushSchema,
} from "./schemas/events";
import { internalErrorResponse } from "./schemas/responses";
import { writingPromptStepSchema } from "./schemas/workflows";
import { AUTHENTICATED_SECURITY, SECURITY_SCHEMES, createSecuritySchemes } from "./security";

const HTTP_METHODS = ["get", "put", "post", "delete", "options", "head", "patch", "trace"] as const;

function tagPaths(tag: string, tagged: ZodOpenApiPathsObject): ZodOpenApiPathsObject {
  return Object.fromEntries(
    Object.entries(tagged).map(([path, pathItem]) => {
      const updated: ZodOpenApiPathItemObject = { ...pathItem };

      for (const method of HTTP_METHODS) {
        const operation = pathItem[method];

        if (operation && !operation.tags) {
          updated[method] = { ...operation, tags: [tag] };
        }
      }

      return [path, updated];
    }),
  );
}

function withOperationDefaults(operation: ZodOpenApiOperationObject): ZodOpenApiOperationObject {
  const { security = AUTHENTICATED_SECURITY, summary, tags, ...rest } = operation;

  return {
    ...rest,
    responses: { ...operation.responses, "500": internalErrorResponse },
    security,
    ...(summary !== undefined && { summary }),
    ...(tags !== undefined && { tags }),
  };
}

function withOperationDefaultsForPath(
  pathItem: ZodOpenApiPathItemObject,
): ZodOpenApiPathItemObject {
  const updated: ZodOpenApiPathItemObject = { ...pathItem };

  for (const method of HTTP_METHODS) {
    const operation = pathItem[method];

    if (operation) {
      updated[method] = withOperationDefaults(operation);
    }
  }

  return updated;
}

function withOperationDefaultsForPaths(paths: ZodOpenApiPathsObject): ZodOpenApiPathsObject {
  return Object.fromEntries(
    Object.entries(paths).map(([path, pathItem]) => [
      path,
      path === "/auth/health" ? pathItem : withOperationDefaultsForPath(pathItem),
    ]),
  );
}

const paths = withOperationDefaultsForPaths({
  ...accountPaths,
  ...tagPaths("Profile", profileQuestionPaths),
  ...tagPaths("Sessions", appAttestPaths),
  ...tagPaths("Courses", catalogPaths),
  ...catalogResourcePaths,
  ...tagPaths("Certificates", certificatePaths),
  ...checkpointPaths,
  ...tagPaths("Library", baseMapPaths),
  ...tagPaths("Code", codeLanguagePaths),
  ...tagPaths("Lessons", codeRunPaths),
  ...tagPaths("Library lessons", completedLessonPaths),
  ...tagPaths("Content fixes", contentFixPaths),
  ...tagPaths("Content fixes", staffPaths),
  ...contentGenerationPaths,
  ...tagPaths("Goals", courseGoalPaths),
  ...tagPaths("Goals", countryPaths),
  ...examPaths,
  ...tagPaths("Workflows", generationPaths),
  ...tagPaths("Sessions", guestPaths),
  ...tagPaths("Onboarding", instrumentWaitlistPaths),
  ...tagPaths("Language", languagePaths),
  ...tagPaths("Language", languageGoalPaths),
  ...tagPaths("Language", languageConversationPaths),
  ...tagPaths("Language", pronunciationPaths),
  ...tagPaths("Language", speechClipPaths),
  ...tagPaths("Language", spokenTakePaths),
  ...tagPaths("Account", learnerProfilePaths),
  ...tagPaths("Profile", howYouLearnPaths),
  ...tagPaths("Account", learnerSummaryPaths),
  ...tagPaths("Library lessons", libraryLessonPaths),
  ...tagPaths("Library lessons", activityHintPaths),
  ...tagPaths("Library lessons", lessonRegenerationPaths),
  ...tagPaths("Library lessons", reviewFlagPaths),
  ...lessonQuestionPaths,
  ...tagPaths("Lessons", buddyTeachingPaths),
  ...tagPaths("Progress", currentUserProgressPaths),
  ...tagPaths("Users", usernamePaths),
  ...tagPaths("Feedback", feedbackPaths),
  ...tagPaths("Files", filePaths),
  ...tagPaths("Sessions", sessionPaths),
  ...tagPaths("Lessons", exampleLinePaths),
  ...tagPaths("Subscriptions", subscriptionPaths),
  ...tagPaths("Passkeys", passkeyPaths),
  ...learnViewPaths,
  ...tagPaths("Learner", placementPaths),
  ...tagPaths("Learner", skillTestPaths),
  ...tagPaths("Learner", testOutPaths),
  ...tagPaths("Goals", goalPaths),
  ...goalMapPaths,
  ...tagPaths("Goal path", goalNextPaths),
  ...tagPaths("Goal path", learnPaths),
  ...tagPaths("Plans", planPaths),
  ...tagPaths("Plans", planAdvicePaths),
  ...tagPaths("Plans", planChangedSincePaths),
  ...tagPaths("Plans", planPreviewPaths),
  ...tagPaths("Memory", memoryPaths),
  ...tagPaths("Milestones", milestonePaths),
  ...tagPaths("Learner", mindMapPaths),
  ...libraryMindMapPaths,
  ...tagPaths("Mind maps", ownMindMapPaths),
  ...sharedMindMapPaths,
  ...tagPaths("People", ownPagePaths),
  ...tagPaths("People", ownPagePublicationPaths),
  ...tagPaths("People", peoplePaths),
  ...tagPaths("Learner", savedLessonPaths),
  ...tagPaths("Learner", skillOutlinePaths),
  ...tagPaths("Mistakes", mistakePaths),
  ...tagPaths("Exams", mockPaths),
  ...tagPaths("Exams", mockSittingPaths),
  ...tagPaths("Onboarding", onboardingPaths),
  ...tagPaths("Brands", { ...brandPaths, ...brandProductPaths }),
  ...tagPaths("Brands", brandRequestPaths),
  ...tagPaths("Learner", onboardingMissionPaths),
  ...tagPaths("Sources", researchSourcePaths),
  ...tagPaths("Account", messageLanguagePaths),
  ...tagPaths("Account", newsletterPaths),
  ...tagPaths("Account", studyReminderPaths),
  ...tagPaths("Study sessions", studySessionPaths),
  ...tagPaths("Study sessions", todayPaths),
  ...tagPaths("Exams", writingGradePaths),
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
          CodeRunEvent: codeRunEventSchema,
          CodeRunPhase: codeRunPhaseSchema,
          CodeRunResult: codeRunResultSchema,
          GenerationEvent: generationEventSchema,
          SaveWritingDraft: saveWritingDraftSchema,
          StudyReminderPush: studyReminderPushSchema,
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
