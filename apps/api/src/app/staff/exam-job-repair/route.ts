import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody } from "@/lib/request-input";
import { repairExamJob } from "@zoonk/core/staff/repair-exam-job";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { NextResponse } from "next/server";
import { z } from "zod";
import { loginRefusal } from "../_utils/login-refusal";

const inputSchema = z.strictObject({ apply: z.boolean().default(false), goalId: uuidSchema() });

export const POST = withApiErrorBoundary("/staff/exam-job-repair", async (request: Request) => {
  const result = await repairExamJob(await readBody(request, inputSchema));

  switch (result.status) {
    case "unauthorized":
    case "forbidden":
    case "missingScope":
      return loginRefusal(result.status);
    case "notFound":
      return errors.notFound("No exam goal has that id");
    case "matches":
    case "preview":
    case "researching":
      return NextResponse.json(result);
    default:
      return result satisfies never;
  }
});
