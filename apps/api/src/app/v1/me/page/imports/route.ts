import { acceptedGeneration } from "@/lib/accepted-generation";
import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { usageDecisionError } from "@/lib/lesson-player-errors";
import { ownPageRefusal } from "@/lib/people/own-page-response";
import { readBody } from "@/lib/request-input";
import { startCvReading } from "@/workflows/people/cv-workflow";
import { isRefusedUsage } from "@zoonk/core/entitlements/contract";
import { pageImportInputSchema } from "@zoonk/core/people/import/contract";
import { admitCvImport } from "@zoonk/core/people/import/import-cv";

async function importCv(request: Request) {
  const { pathname } = await readBody(request, pageImportInputSchema);
  const result = await admitCvImport(pathname);

  if (isRefusedUsage(result)) {
    return usageDecisionError(result);
  }

  if (result.status === "ready") {
    return acceptedGeneration(await startCvReading(result.cv));
  }

  return result.status === "notFound" ? accessError(result.status) : ownPageRefusal(result);
}

export const POST = withApiErrorBoundary("/v1/me/page/imports", importCv);
