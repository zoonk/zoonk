import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody } from "@/lib/request-input";
import { startLanguageCourseRepair } from "@/workflows/staff/language-course-repair-workflow";
import { repairLanguageCourses } from "@zoonk/core/staff/repair-language-courses";
import { NextResponse } from "next/server";
import { z } from "zod";
import { loginRefusal } from "../_utils/login-refusal";

const inputSchema = z.strictObject({ apply: z.boolean().default(false) });

export const POST = withApiErrorBoundary(
  "/staff/language-course-repair",
  async (request: Request) => {
    const result = await repairLanguageCourses(await readBody(request, inputSchema));

    if (
      result.status === "forbidden" ||
      result.status === "missingScope" ||
      result.status === "unauthorized"
    ) {
      return loginRefusal(result.status);
    }

    return result.status === "start"
      ? NextResponse.json({
          bands: result.bands.length,
          costUsd: result.costUsd,
          plansBehind: result.plansBehind,
          plansStudied: result.plansStudied,
          runId: await startLanguageCourseRepair(),
          status: "started",
        })
      : NextResponse.json(result);
  },
);
