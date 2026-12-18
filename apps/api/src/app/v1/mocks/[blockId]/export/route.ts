import { withApiErrorBoundary } from "@/lib/api-handler";
import { examError } from "@/lib/exam-errors";
import { mockPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams } from "@/lib/request-input";
import { type MockExport, getMockExport } from "@zoonk/core/exams/mocks/get-mock-export";
import { toSlug } from "@zoonk/utils/string";
import { NextResponse } from "next/server";

/** A header carries ASCII only, so an exam named in another script keeps just "mock". */
function getFileName({ exam }: MockExport): string {
  const slug = exam.name && toSlug(exam.name).replaceAll(/[^a-z0-9-]/gu, "");

  const name = [slug, "mock", exam.mockNumber, exam.date].filter(Boolean).join("-");

  return `zoonk-${name}.json`;
}

async function exportMock(_request: Request, context: RouteContext<"/v1/mocks/[blockId]/export">) {
  const path = await readPathParams(context, mockPathParamsSchema);
  const result = await getMockExport(path.blockId);

  if (result.status !== "ready") {
    return examError(result);
  }

  // Indented, so the learner can read the file too.
  return new NextResponse(JSON.stringify(result.file, null, 2), {
    headers: {
      "Content-Disposition": `attachment; filename="${getFileName(result.file)}"`,
      "Content-Type": "application/json; charset=utf-8",
    },
  });
}

export const GET = withApiErrorBoundary("/v1/mocks/[blockId]/export", exportMock);
