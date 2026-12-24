import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody } from "@/lib/request-input";
import { startWriting } from "@/workflows/schools/start-writing";
import { findSchoolContent } from "@zoonk/core/staff/find-school-content";
import { requestSchoolContent } from "@zoonk/core/staff/write-school-content";
import { NextResponse } from "next/server";
import { z } from "zod";
import { staffResponse } from "../_utils/response";
import { loginRefusal } from "../content-fixes/_utils/response";

const name = z.string().trim().min(1);

const inputSchema = z.strictObject({
  apply: z.boolean().default(false),
  curriculum: name,
  from: name.nullable().default(null),
  grade: name,
  subject: name,
});

export const GET = withApiErrorBoundary("/staff/school-content", async (request: Request) =>
  staffResponse(await findSchoolContent(new URL(request.url).searchParams.get("item"))),
);

export const POST = withApiErrorBoundary("/staff/school-content", async (request: Request) => {
  const result = await requestSchoolContent({
    ...(await readBody(request, inputSchema)),
    now: new Date(),
  });

  switch (result.status) {
    case "preview":
      return NextResponse.json({
        forecastUsd: result.forecastUsd,
        items: result.items,
        leftUsd: result.leftUsd,
      });
    case "start":
      return NextResponse.json({ runIds: await Promise.all(result.runs.map(startWriting)) });
    case "full":
      return errors.badRequest(result.message);
    case "notFound":
      return errors.notFound(result.message);
    case "forbidden":
    case "missingScope":
    case "unauthorized":
      return loginRefusal(result.status);
    default:
      return result satisfies never;
  }
});
