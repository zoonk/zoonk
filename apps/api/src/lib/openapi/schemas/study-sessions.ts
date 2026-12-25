import { trueFalseLabelsSchema } from "@zoonk/core/library/exams/true-false-labels";
import { playScoreSchema } from "@zoonk/core/library/instruments/play-score-contract";
import { listeningSetViewSchema } from "@zoonk/core/library/listening/listening-set-view";
import { studyBlockSchema } from "@zoonk/core/sessions/block-view-contract";
import {
  formattedAnswerSchema,
  questionAnswerSchema,
} from "@zoonk/core/sessions/completion-contract";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { checkpointAnsweredQuestionsSchema } from "./checkpoint-evidence";
import { lessonReplaySchema } from "./mistakes";
import { studyBlockQuestionSchema } from "./study-block-question";

export const logicalDateSchema = z.iso.date().meta({ description: "Learner-local calendar date" });

const studyBlockSayItSchema = z
  .object({
    answered: z
      .object({ isCorrect: z.boolean() })
      .nullable()
      .meta({
        description: "Its one answer, out loud or on its listening screen; null until given",
      }),
    lesson: lessonReplaySchema.meta({
      description:
        "The lesson speaking screen (`step.kind` `spokenAnswer`) the learner met, with its listening version (`step.listening`)",
    }),
    replacesItemIds: z
      .array(uuidSchema())
      .meta({
        description:
          "The block's questions it takes the place of. They stay in `questions` for apps that don't know this field",
      }),
  })
  .meta({ id: "StudyBlockSayIt" });

export const studyBlockDetailResponseSchema = z
  .object({
    answeredQuestions: checkpointAnsweredQuestionsSchema,
    block: studyBlockSchema,
    hints: z.boolean().meta({ description: "False in checkpoints: a duel without hints" }),
    play: playScoreSchema
      .optional()
      .meta({
        description:
          "The set an instrument course's practice, Review or stage end plays in place of questions. Finish the block with what was heard (`played`)",
      }),
    questions: z.array(studyBlockQuestionSchema),
    sayIt: studyBlockSayItSchema
      .nullable()
      .optional()
      .meta({
        description:
          "For a goal focused on conversation: a sentence to say out loud in place of some of the block's questions, answered once (POST /v1/steps/{stepId}/spoken-answers with `blockId` and `studySessionId`, or its listening screen with POST /v1/study-sessions/{sessionId}/blocks/{blockId}/say-it-answers). Null or absent for other blocks",
      }),
    trueFalseLabels: trueFalseLabelsSchema,
  })
  .meta({ id: "StudyBlockDetail" });

export const studyAnswerFeedbackResponseSchema = z
  .object({
    blank: z
      .boolean()
      .meta({
        description:
          "A statement left blank (`{ dontKnow: true }`) where a wrong answer cancels a right one: neither right nor a mistake, and it isn't saved as a mistake",
      }),
    correctAnswer: questionAnswerSchema
      .nullable()
      .meta({ description: "Null in checkpoints until they end" }),
    explanation: z.string().nullable(),
    formattedAnswer: formattedAnswerSchema,
    hyperdrive: z.object({ level: z.int().min(1), streak: z.int().min(0) }),
    isCorrect: z.boolean(),
    mistakeFixed: z.boolean(),
    reinforcementLessons: z
      .number()
      .int()
      .min(0)
      .nullable()
      .meta({
        description:
          "Actual available reinforcement lessons for the checkpoint's misses, using the same selection as the rematch scheduler; null for other blocks",
      }),
    savedToNotebook: z.boolean(),
    transcript: listeningSetViewSchema.shape.transcript.meta({
      description:
        "A recording's transcript (who said what, in order) once this answer completes its questions in the block; null otherwise, and always before, since it would answer them",
    }),
    trap: z
      .string()
      .nullable()
      .meta({
        description:
          "In a trap drill, the misconception matching the wrong answer; null for correct, unknown, or unmatched answers",
      }),
    workedSteps: z
      .array(z.string())
      .meta({
        description:
          "A math problem's worked steps with the numbers it showed; empty for other questions and in checkpoints until they end",
      }),
  })
  .meta({ id: "StudyAnswerFeedback" });
