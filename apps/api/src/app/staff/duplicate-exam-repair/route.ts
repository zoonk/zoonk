import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody } from "@/lib/request-input";
import { repairDuplicateExam } from "@zoonk/core/staff/repair-duplicate-exam";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { NextResponse } from "next/server";
import { z } from "zod";
import { loginRefusal } from "../_utils/login-refusal";

const inputSchema = z.strictObject({
  apply: z.boolean().default(false),
  copyId: uuidSchema(),
  keptId: uuidSchema(),
});

export const POST = withApiErrorBoundary(
  "/staff/duplicate-exam-repair",
  async (request: Request) => {
    const result = await repairDuplicateExam(await readBody(request, inputSchema));

    switch (result.status) {
      case "unauthorized":
      case "forbidden":
      case "missingScope":
        return loginRefusal(result.status);
      case "notFound":
        return errors.notFound("Both ids must be shared exams that weren't merged yet");
      case "sameExam":
        return errors.badRequest("The two ids are the same exam");
      case "merged":
      case "preview":
        return NextResponse.json(result);
      default:
        return result satisfies never;
    }
  },
);
