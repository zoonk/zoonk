import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody } from "@/lib/request-input";
import { writeDemoCompany } from "@zoonk/core/staff/write-demo-company";
import { NextResponse } from "next/server";
import { z } from "zod";
import { loginRefusal } from "../_utils/login-refusal";

const inputSchema = z.strictObject({ apply: z.boolean().default(false) });

export const POST = withApiErrorBoundary("/staff/demo-company", async (request: Request) => {
  const result = await writeDemoCompany(await readBody(request, inputSchema));

  switch (result.status) {
    case "unauthorized":
    case "forbidden":
    case "missingScope":
      return loginRefusal(result.status);
    case "noReviewer":
      return errors.notFound("The reviewers' account isn't there. Sign in with it once first.");
    case "notWritten":
      return errors.conflict(`The company is there without its course: ${result.why}`);
    case "preview":
    case "written":
      return NextResponse.json(result);
    default:
      return result satisfies never;
  }
});
