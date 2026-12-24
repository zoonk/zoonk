import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody } from "@/lib/request-input";
import { diariesRequestSchema } from "@/lib/schools/file-requests";
import { printDiaries } from "@zoonk/core/schools/diary/diaries-to-print";
import { PAPERS_MISSING_HEADER } from "@zoonk/core/schools/marks/papers-to-print";
import { type NextRequest } from "next/server";

async function createDiaries(request: NextRequest) {
  const printed = await printDiaries(await readBody(request, diariesRequestSchema));

  return printed
    ? new Response(printed.body, {
        headers: {
          "Cache-Control": "private, no-store",
          "Content-Type": "application/pdf",
          [PAPERS_MISSING_HEADER]: printed.headers.get(PAPERS_MISSING_HEADER) ?? "",
        },
      })
    : errors.notFound();
}

export const POST = withApiErrorBoundary("/v1/schools/diaries", createDiaries);
