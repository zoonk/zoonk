import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { isFromOurApps } from "@/lib/own-apps";
import { readBody } from "@/lib/request-input";
import { startBrandPage } from "@/workflows/brands/pages/start";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { NextResponse } from "next/server";
import { z } from "zod";

const MAX_BATCH = 50;

const schema = z.strictObject({
  jobs: z
    .array(
      z.strictObject({
        again: z.boolean().optional(),
        language: z.enum(SUPPORTED_LOCALES),
        organizationId: uuidSchema(),
      }),
    )
    .min(1)
    .max(MAX_BATCH),
});

async function startPages(request: Request) {
  if (!isFromOurApps(request)) {
    return errors.unauthorized();
  }

  const { jobs } = await readBody(request, schema);
  await Promise.all(jobs.map((job) => startBrandPage(job)));
  return NextResponse.json({ started: true });
}
export const POST = withApiErrorBoundary("/internal/brand-pages/start", startPages);
