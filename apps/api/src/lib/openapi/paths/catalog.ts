import { sampleLessonsResponseSchema } from "@zoonk/core/catalog/sample-lesson-contract";
import { z } from "zod";
import { paginationSchema } from "../schemas/common";
import {
  courseCategoryCountsQuerySchema,
  courseCategoryCountsSchema,
  courseListQuerySchema,
  courseResultSchema,
  sampleLessonsQuerySchema,
} from "../schemas/courses";
import { goalPathParamsSchema } from "../schemas/paths";
import {
  badRequestResponse,
  notFoundResponse,
  unauthorizedResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { AUTHENTICATED_SECURITY, PUBLIC_SECURITY } from "../security";

const courseSearchResponseSchema = z.object({
  data: z.array(courseResultSchema),
  pagination: paginationSchema,
});

const courseSearchResponses = {
  "200": {
    content: { "application/json": { schema: courseSearchResponseSchema } },
    description: "Paginated course results",
  },
  "400": badRequestResponse,
};

export const catalogPaths = {
  "/catalog/categories": {
    get: {
      operationId: "listCourseCategoryCounts",
      requestParams: { query: courseCategoryCountsQuerySchema },
      responses: {
        "200": {
          content: { "application/json": { schema: courseCategoryCountsSchema } },
          description: "Listed courses in all and per category",
        },
        "400": validationErrorResponse,
      },
      security: PUBLIC_SECURITY,
      summary: "Count published courses per category",
      tags: ["Courses"],
    },
  },
  "/courses": {
    get: {
      operationId: "listCourses",
      requestParams: { query: courseListQuerySchema },
      responses: courseSearchResponses,
      security: PUBLIC_SECURITY,
      summary: "List published courses",
      tags: ["Courses"],
    },
  },
  "/goals/{goalId}/sample-lessons": {
    get: {
      description:
        "The lessons to try while one of the learner's goals waits (its first lesson, its plan, an exam's notice, a test): `listSampleLessons` without the goal's own course, which is being written for it. That is the course its plan follows, the course its first lesson opens before the plan names one, and for a language goal any course in that language. When it was one of three, two are left.",
      operationId: "listGoalSampleLessons",
      requestParams: { path: goalPathParamsSchema, query: sampleLessonsQuerySchema },
      responses: {
        "200": {
          content: { "application/json": { schema: sampleLessonsResponseSchema } },
          description: "The lessons, in `listSampleLessons`'s order",
        },
        "400": validationErrorResponse,
        "401": unauthorizedResponse,
        "404": notFoundResponse,
      },
      security: AUTHENTICATED_SECURITY,
      summary: "List lessons to try while a goal waits",
      tags: ["Learner"],
    },
  },
  "/sample-lessons": {
    get: {
      description:
        "Up to three written lessons to play without a goal: the first lesson of the course most goals of each kind followed lately, in the app language. A kind with none gives its place to another. Playing one is an ordinary lesson start. The same for everyone.",
      operationId: "listSampleLessons",
      requestParams: { query: sampleLessonsQuerySchema },
      responses: {
        "200": {
          content: { "application/json": { schema: sampleLessonsResponseSchema } },
          description: "The lessons, a language's first, then an exam's, then a course's",
        },
        "400": validationErrorResponse,
      },
      security: PUBLIC_SECURITY,
      summary: "List lessons to try",
      tags: ["Courses"],
    },
  },
};
