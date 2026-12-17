import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody } from "@/lib/request-input";
import { readRunActivity } from "@/workflows/_shared/run-activity";
import { startOnce } from "@/workflows/_shared/run-token";
import { getLessonContentHookToken } from "@/workflows/lessons/lesson-content-result";
import { lessonContentWorkflow } from "@/workflows/lessons/lesson-content-workflow";
import { writeSampleOpenings } from "@zoonk/core/staff/write-sample-openings";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { NextResponse } from "next/server";
import { z } from "zod";
import { loginRefusal } from "../content-fixes/_utils/response";

const MAX_LESSONS = 30;

const inputSchema = z
  .strictObject({
    apply: z.boolean().default(false),
    lessonIds: z.array(uuidSchema()).max(MAX_LESSONS).default([]),
  })
  .refine(({ apply, lessonIds }) => !apply || lessonIds.length > 0, {
    error: "Name the lessons the preview lists to write",
    path: ["lessonIds"],
  });

export const POST = withApiErrorBoundary("/staff/sample-openings", async (request: Request) => {
  const result = await writeSampleOpenings({
    ...(await readBody(request, inputSchema)),
    writerActivity: readRunActivity,
  });

  switch (result.status) {
    case "unauthorized":
    case "forbidden":
    case "missingScope":
      return loginRefusal(result.status);
    case "notPreviewed":
      return errors.conflict(
        `Not on the lessons to try now, so nothing was written: ${result.lessonIds.join(", ")}. Run the preview again.`,
      );
    case "preview":
      return NextResponse.json(result);
    case "start": {
      const runs = await Promise.all(
        result.writing.map(async ({ forExam, lessonId }) => ({
          lessonId,
          runId: await startOnce(
            lessonContentWorkflow,
            [{ forExam, lessonId, wait: "later" }],
            getLessonContentHookToken(lessonId),
          ),
        })),
      );

      return NextResponse.json({ shelves: result.shelves, skipped: result.skipped, writing: runs });
    }
    default:
      return result satisfies never;
  }
});
