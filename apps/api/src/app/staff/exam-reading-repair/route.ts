import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { startNoticeReadingAgain } from "@/lib/freshness";
import { readBody } from "@/lib/request-input";
import { repairExamReading } from "@zoonk/core/staff/repair-exam-reading";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { NextResponse } from "next/server";
import { z } from "zod";
import { loginRefusal } from "../content-fixes/_utils/response";

const inputSchema = z.strictObject({
  apply: z.boolean().default(false),
  examBlueprintId: uuidSchema(),
});

export const POST = withApiErrorBoundary("/staff/exam-reading-repair", async (request: Request) => {
  const input = await readBody(request, inputSchema);
  const result = await repairExamReading(input);

  switch (result.status) {
    case "unauthorized":
    case "forbidden":
    case "missingScope":
      return loginRefusal(result.status);
    case "notFound":
      return errors.notFound("No shared exam with a notice has that id");
    case "preview":
      return NextResponse.json(result);
    case "start":
      return NextResponse.json({
        exam: result.exam,
        runId: await startNoticeReadingAgain(input.examBlueprintId),
        status: "started",
      });
    default:
      return result satisfies never;
  }
});
