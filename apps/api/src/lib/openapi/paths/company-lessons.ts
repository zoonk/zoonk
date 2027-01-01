import { companyAskInputSchema, lessonVisitInputSchema } from "@zoonk/core/brands/lessons/contract";
import {
  brandCoursePathParamsSchema,
  brandLanguageQuerySchema,
  companyCoursePageSchema,
  companyLessonQuerySchema,
  companyLessonSchema,
  companyLessonWordsSchema,
  lessonVisitPathParamsSchema,
} from "../schemas/brands";
import { brandPathParamsSchema } from "../schemas/paths";
import {
  jsonBody,
  jsonResponse,
  notFoundResponse,
  tooManyRequestsResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { PUBLIC_SECURITY } from "../security";

export const companyLessonPaths = {
  "/brands/{brandSlug}/asks": {
    post: {
      description:
        "Sends the company what a visitor of its page looked for and didn't find, in their words. The same words count as one, and nothing says who sent them. Anyone can call it.",
      operationId: "askCompany",
      requestBody: jsonBody(companyAskInputSchema),
      requestParams: { path: brandPathParamsSchema },
      responses: {
        "204": { description: "Sent" },
        "400": validationErrorResponse,
        "404": notFoundResponse,
        "429": tooManyRequestsResponse,
      },
      security: PUBLIC_SECURITY,
      summary: "Ask a company",
    },
  },
  "/brands/{brandSlug}/company-courses/{courseSlug}": {
    get: {
      description:
        "One of `companyCourses` by its address, which works in any language it's written in, and opens it in the language asked for when it has it. A lesson by itself comes back too, as a course of one.",
      operationId: "getCompanyCourse",
      requestParams: { path: brandCoursePathParamsSchema, query: brandLanguageQuerySchema },
      responses: {
        "200": jsonResponse(companyCoursePageSchema, "The course"),
        "400": validationErrorResponse,
        "404": notFoundResponse,
      },
      security: PUBLIC_SECURITY,
      summary: "Get a company's course",
    },
  },
  "/brands/{brandSlug}/company-lesson-words": {
    get: {
      description:
        "What every lesson of `companyCourses` says, to search them by. A long page's is far more than its titles, so ask once someone starts to search.",
      operationId: "listCompanyLessonWords",
      requestParams: { path: brandPathParamsSchema, query: brandLanguageQuerySchema },
      responses: {
        "200": jsonResponse(companyLessonWordsSchema, "Each lesson's words"),
        "400": validationErrorResponse,
        "404": notFoundResponse,
      },
      security: PUBLIC_SECURITY,
      summary: "List what a company's lessons say",
    },
  },
  "/brands/{brandSlug}/company-lessons/{courseSlug}": {
    get: {
      description:
        "A lesson of `companyCourses`, ready to play. Anyone can: it needs no account or guest, starts no plan and saves no answers. Its address works in any language it's written in, and opens it in the language asked for when it has it. A `ring` on a screen's picture is what to press to go on, and a screen's `action` opens the place it's about. On the last screen of a lesson by itself, that's how the lesson ends.",
      operationId: "getCompanyLesson",
      requestParams: { path: brandCoursePathParamsSchema, query: companyLessonQuerySchema },
      responses: {
        "200": jsonResponse(companyLessonSchema, "The lesson"),
        "400": validationErrorResponse,
        "404": notFoundResponse,
      },
      security: PUBLIC_SECURITY,
      summary: "Get a company's lesson",
    },
  },
  "/brands/{brandSlug}/lessons/{lessonId}/visits": {
    post: {
      description:
        "Counts what just happened in a lesson of `companyCourses`, for the company to see how far people get. The counts name nobody. Never wait for its answer, and never send one again that failed.",
      operationId: "countLessonVisit",
      requestBody: jsonBody(lessonVisitInputSchema),
      requestParams: { path: lessonVisitPathParamsSchema },
      responses: {
        "204": { description: "Counted" },
        "400": validationErrorResponse,
        "404": notFoundResponse,
      },
      security: PUBLIC_SECURITY,
      summary: "Count a visit to a company's lesson",
    },
  },
};
