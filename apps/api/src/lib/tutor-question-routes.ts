import { accessError, errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { usageDecisionError } from "@/lib/lesson-player-errors";
import { readBody, readPathParams, readQueryParams } from "@/lib/request-input";
import {
  type TutorTarget,
  createLessonQuestionInputSchema,
  getLessonQuestionThreadInputSchema,
} from "@zoonk/core/lesson-questions/contract";
import { createLessonQuestion } from "@zoonk/core/lesson-questions/create-lesson-question";
import { getLessonQuestionThread } from "@zoonk/core/lesson-questions/get-lesson-question-thread";
import { wordTutorSuggestion } from "@zoonk/player/questions/tutor-suggestion-words";
import { type NextRequest, NextResponse } from "next/server";
import { type z } from "zod";
import { serializeActivityResult } from "./activity-response";

type QuestionsRouteContext = { params: Promise<unknown> };

export function tutorQuestionRoutes<TPath>({
  pathSchema,
  toTarget,
}: {
  pathSchema: z.ZodType<TPath>;
  toTarget: (path: TPath) => TutorTarget;
}) {
  async function getQuestions(request: Request, context: QuestionsRouteContext) {
    const query = readQueryParams(request, getLessonQuestionThreadInputSchema);

    const path = await readPathParams(context, pathSchema);

    const result = await getLessonQuestionThread({ ...query, target: toTarget(path) });

    if (result.status === "invalidCursor") {
      return errors.badRequest("Invalid lesson question cursor");
    }

    if (result.status !== "ready") {
      return accessError(result.status);
    }

    return NextResponse.json(result.thread);
  }

  /** Saved before generation, so a disconnect can't lose the learner's turn; a question the allowance refuses isn't saved. */
  async function postQuestion(request: NextRequest, context: QuestionsRouteContext) {
    const [body, path] = await Promise.all([
      readBody(request, createLessonQuestionInputSchema),
      readPathParams(context, pathSchema),
    ]);

    const result = await createLessonQuestion({
      input: body,
      target: toTarget(path),
      wordSuggestion: wordTutorSuggestion,
    });

    if (result.status === "invalidContext") {
      return errors.unprocessableEntity("Question context is not available here");
    }

    if (result.status === "conflict") {
      return errors.conflict("Question conflicts with an existing request or unfinished turn");
    }

    if (result.status === "usageRefused") {
      return usageDecisionError(result.decision);
    }

    if (result.status !== "created") {
      return accessError(result.status);
    }

    return NextResponse.json(
      serializeActivityResult({ ...result.question, missionMoment: result.missionMoment }),
      { status: 201 },
    );
  }

  return { GET: withApiErrorBoundary(getQuestions), POST: withApiErrorBoundary(postQuestion) };
}
