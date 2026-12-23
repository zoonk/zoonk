import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody } from "@/lib/request-input";
import { startBrandPage } from "@/workflows/brands/pages/start";
import { requestBrandPage } from "@zoonk/core/brands/pages/request-page";
import { siteUrl } from "@zoonk/core/brands/sites/site-url";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { BRAND_PAGES_SECRET_HEADER, matchesSharedSecret } from "@zoonk/utils/shared-secret";
import { NextResponse } from "next/server";
import { z } from "zod";

const MAX_ADDRESS_LENGTH = 2048;

const requestSchema = z.strictObject({
  locale: z.enum(SUPPORTED_LOCALES),
  website: z.string().trim().min(1).max(MAX_ADDRESS_LENGTH),
});

async function makePage(request: Request) {
  if (
    !matchesSharedSecret(
      process.env.BRAND_PAGES_SECRET,
      request.headers.get(BRAND_PAGES_SECRET_HEADER),
    )
  ) {
    return errors.unauthorized();
  }

  const input = await readBody(request, requestSchema);
  const result = await requestBrandPage(input);

  if (result.status !== "accepted") {
    return result.status === "invalid" ? errors.badRequest() : errors.serviceUnavailable();
  }

  if (result.job) {
    await startBrandPage(result.job);
  }

  const path = result.previewKey ? `/open/${result.previewKey}` : "/";
  return NextResponse.json({ url: siteUrl({ path, slug: result.slug }) });
}
export const POST = withApiErrorBoundary("/internal/brand-pages", makePage);
