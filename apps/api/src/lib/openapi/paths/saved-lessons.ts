import {
  saveLessonSchema,
  savedLessonListSchema,
  savedLessonStateSchema,
} from "@zoonk/core/saved-lessons/contract";
import { goalPathParamsSchema } from "../schemas/paths";
import { authenticatedResourceErrors, jsonBody, jsonResponse } from "../schemas/responses";

export const savedLessonPaths = {
  "/goals/{goalId}/saved-lessons": {
    get: {
      description:
        "The learner's saves made from this goal or for a lesson in its plan, newest save first. Unavailable lessons retain their saved titles.",
      operationId: "listSavedLessons",
      requestParams: { path: goalPathParamsSchema },
      responses: {
        "200": jsonResponse(savedLessonListSchema, "The goal's saved lessons"),
        ...authenticatedResourceErrors,
      },
      summary: "List saved lessons",
    },
    post: {
      description:
        "Sets the learner's desired saved state for a lesson. Saving requires a lesson available to start and keeps the first save time on repeats. Removing needs only the learner's own save, from any goal.",
      operationId: "saveLesson",
      requestBody: jsonBody(saveLessonSchema),
      requestParams: { path: goalPathParamsSchema },
      responses: {
        "200": jsonResponse(savedLessonStateSchema, "The lesson's saved state"),
        ...authenticatedResourceErrors,
      },
      summary: "Save or remove a lesson",
    },
  },
};
