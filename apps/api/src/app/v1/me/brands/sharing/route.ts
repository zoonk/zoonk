import { accessError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { withApiImageUrls } from "@/lib/file-urls";
import { listSharedCompanies } from "@zoonk/core/brands/following/company-sharing";
import { NextResponse } from "next/server";

async function listSharing() {
  const result = await listSharedCompanies();

  return result.status === "ready"
    ? NextResponse.json(withApiImageUrls({ companies: result.companies }))
    : accessError(result.status);
}

export const GET = withApiErrorBoundary("/v1/me/brands/sharing", listSharing);
