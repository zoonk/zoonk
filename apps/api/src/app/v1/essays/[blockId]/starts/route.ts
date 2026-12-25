import { createErrorResponse, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { examError } from "@/lib/exam-errors";
import { essayPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams } from "@/lib/request-input";
import { studySessionErrorCodes } from "@/lib/study-session-errors";
import { ensureWritingPrompts } from "@/workflows/sessions/writing-prompt-workflow";
import { startWriting } from "@zoonk/core/exams/essays/start-writing";
import { writingStartInputSchema } from "@zoonk/core/exams/essays/writing-contract";
import { canFundWritingPrompts } from "@zoonk/core/library/items/_utils/writing-prompt-spend";
import { NextResponse } from "next/server";

function writingConflict({ code = "CONFLICT", message }: { code?: string; message: string }) {
  return createErrorResponse({ code, message, status: httpStatus.conflict });
}

async function postStart(request: Request, context: { params: Promise<{ blockId: string }> }) {
  const [path, input] = await Promise.all([
    readPathParams(context, essayPathParamsSchema),
    readBody(request, writingStartInputSchema),
  ]);

  const start = () => startWriting({ blockId: path.blockId, ...input });
  let result = await start();

  if (result.status === "needsPrompt") {
    if (!(await canFundWritingPrompts(result.input.userId, result.input.count))) {
      return examError({ status: "signUpRequired" });
    }

    const supply = await ensureWritingPrompts(result.input);

    if (supply.status === "writing") {
      return NextResponse.json(supply, {
        headers: { Location: `/v1/generations/${encodeURIComponent(supply.runId)}` },
        status: 202,
      });
    }

    result = await start();

    if (
      result.status !== "ready" &&
      result.status !== "signUpRequired" &&
      result.status !== "limitReached" &&
      result.status !== "taskRemoved"
    ) {
      return writingConflict({ message: "Start writing again" });
    }
  }

  switch (result.status) {
    case "ready":
      return NextResponse.json(result);
    case "limitReached":
      return NextResponse.json(result, { status: httpStatus.tooManyRequests });
    case "invalidRewrite":
      return writingConflict({ message: "Choose the latest answer to rewrite" });
    case "taskRemoved":
      return writingConflict({ message: "This writing task is no longer on the exam" });
    case "blockNotActive":
      return writingConflict({
        code: studySessionErrorCodes.blockNotActive,
        message: "Start the block before sending the essay",
      });
    case "notFound":
    case "signUpRequired":
    case "unauthorized":
      return examError(result);
    default:
      return result satisfies never;
  }
}

export const POST = withApiErrorBoundary("/v1/essays/[blockId]/starts", postStart);
