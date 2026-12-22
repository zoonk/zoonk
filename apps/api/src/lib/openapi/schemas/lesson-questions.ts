import {
  createLessonQuestionInputSchema,
  createdLessonQuestionSchema,
  getLessonQuestionThreadInputSchema,
  lessonQuestionContextInputSchema,
  lessonQuestionResourceSchema,
  lessonQuestionThreadResourceSchema,
} from "@zoonk/core/lesson-questions/contract";
import { z } from "zod";

const lessonQuestionContextInputOpenAPISchema = lessonQuestionContextInputSchema.meta({
  id: "LessonQuestionContextInput",
});

export const lessonQuestionThreadQuerySchema = getLessonQuestionThreadInputSchema
  .extend({
    contextKind: getLessonQuestionThreadInputSchema.shape.contextKind.meta({
      description: "Filter by context kind; use lesson for the completion conversation",
    }),
    cursor: getLessonQuestionThreadInputSchema.shape.cursor.meta({
      description: "Opaque cursor returned in nextCursor",
    }),
    stepId: getLessonQuestionThreadInputSchema.shape.stepId.meta({
      description:
        "Return questions and answer explanations for this step only; pagination uses the same filter",
    }),
  })
  .meta({ id: "LessonQuestionThreadQuery" });

export const createLessonQuestionRequestSchema = createLessonQuestionInputSchema
  .extend({
    context: lessonQuestionContextInputOpenAPISchema,
    requestId: createLessonQuestionInputSchema.shape.requestId.meta({
      description: "Client-generated idempotency key reused for exact request retries",
    }),
    suggestion: createLessonQuestionInputSchema.shape.suggestion.meta({
      description:
        "The tutor's suggestion the learner tapped: the `id` of one of the lesson's `tutorSuggestions` (`GET /v1/library/lessons/{lessonId}`). The question is stored in that suggestion's words, whatever `question` says, and a lesson screen's suggestion is answered once for everyone who taps it there; anything typed is answered as the learner's own question",
    }),
  })
  .meta({ id: "CreateLessonQuestionRequest" });

export const lessonQuestionResponseSchema = lessonQuestionResourceSchema.meta({
  id: "LessonQuestion",
});

export const createdLessonQuestionResponseSchema = createdLessonQuestionSchema.meta({
  id: "CreatedLessonQuestion",
});

export const lessonQuestionThreadResponseSchema = lessonQuestionThreadResourceSchema
  .extend({
    hasMore: lessonQuestionThreadResourceSchema.shape.hasMore.meta({
      description: "Whether an earlier page exists",
    }),
    nextCursor: lessonQuestionThreadResourceSchema.shape.nextCursor.meta({
      description: "Opaque cursor for the earlier page",
    }),
    questions: z.array(lessonQuestionResponseSchema),
  })
  .meta({ id: "LessonQuestionThread" })
  .nullable();

export const lessonQuestionAnswerStreamSchema = z
  .string()
  .meta({
    description:
      "AI SDK UI message stream. Each data field contains a UI message chunk and the stream ends with a [DONE] event.",
    examples: ['data: {"type":"text-delta","id":"answer","delta":"An orbit is..."}\n\n'],
  });
