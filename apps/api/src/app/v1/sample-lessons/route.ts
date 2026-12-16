import { withApiErrorBoundary } from "@/lib/api-handler";
import { sampleLessonsQuerySchema } from "@/lib/openapi/schemas/courses";
import { readQueryParams } from "@/lib/request-input";
import { listSampleLessons } from "@zoonk/core/catalog/sample-lessons";
import { NextResponse } from "next/server";

async function getSampleLessons(request: Request) {
  const { language } = readQueryParams(request, sampleLessonsQuerySchema);

  return NextResponse.json({ lessons: await listSampleLessons({ language }) });
}

export const GET = withApiErrorBoundary("/v1/sample-lessons", getSampleLessons);
