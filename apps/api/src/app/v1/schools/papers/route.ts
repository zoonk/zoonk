import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody } from "@/lib/request-input";
import { papersRequestSchema } from "@/lib/schools/file-requests";
import {
  PAPERS_MISSING_HEADER,
  printPapers,
  printSharedPaper,
} from "@zoonk/core/schools/marks/papers-to-print";
import { type NextRequest } from "next/server";

async function createPapers(request: NextRequest) {
  const asked = await readBody(request, papersRequestSchema);

  const printed = await ("personId" in asked ? printSharedPaper(asked) : printPapers(asked));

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

export const POST = withApiErrorBoundary("/v1/schools/papers", createPapers);
