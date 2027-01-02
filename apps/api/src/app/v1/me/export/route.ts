import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { withApiImageUrls } from "@/lib/file-urls";
import { exportCurrentUserData } from "@zoonk/core/users/export-current-user-data";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { NextResponse } from "next/server";

async function exportAccountData() {
  const exported = await exportCurrentUserData();

  if (!exported) {
    return errors.unauthorized();
  }

  const date = toIsoDay(exported.exportedAt);

  return NextResponse.json(withApiImageUrls(exported), {
    headers: { "Content-Disposition": `attachment; filename="zoonk-data-${date}.json"` },
  });
}

export const GET = withApiErrorBoundary("/v1/me/export", exportAccountData);
