import {
  readyLessonsQuerySchema,
  readyLessonsResponseSchema,
} from "@zoonk/core/catalog/ready-lesson-contract";
import { z } from "zod";
import { paginationSchema } from "../schemas/common";
import {
  courseCategoryCountsQuerySchema,
  courseCategoryCountsSchema,
  courseListQuerySchema,
  courseResultSchema,
} from "../schemas/courses";
import {
  badRequestResponse,
  notFoundResponse,
  unauthorizedResponse,
  validationErrorResponse,
} from "../schemas/responses";
import { OPTIONAL_AUTHENTICATION_SECURITY, PUBLIC_SECURITY } from "../security";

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
  "/ready-lessons": {
    get: {
      description:
        "First lessons anyone can play at once, guests and visitors included, in the learner's language: written lessons that open a public course, a page at a time. Without `query` the first page opens with the courses most goals followed lately, then every course in title order. With `goalId` (the signed-in learner's own goal) its own course is left out, since its lesson 1 is being written for it. Reading starts nothing; playing one is an ordinary lesson start.",
      operationId: "listReadyLessons",
      requestParams: { query: readyLessonsQuerySchema },
      responses: {
        "200": {
          content: { "application/json": { schema: readyLessonsResponseSchema } },
          description: "A page of ready lessons",
        },
        "400": validationErrorResponse,
        "401": unauthorizedResponse,
        "404": notFoundResponse,
      },
      security: OPTIONAL_AUTHENTICATION_SECURITY,
      summary: "List lessons ready to play",
      tags: ["Courses"],
    },
  },
};
