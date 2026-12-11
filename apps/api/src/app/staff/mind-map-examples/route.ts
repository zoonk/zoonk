import { createErrorResponse, errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody } from "@/lib/request-input";
import { mindMapStructureSchema } from "@zoonk/ai/tasks/mind-maps/mind-map-schema";
import { seedExampleMindMaps } from "@zoonk/core/staff/seed-example-mind-maps";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { NextResponse } from "next/server";
import { z } from "zod";

const MAX_MAPS = 100;
const MAX_SIDE = 4096;

const pictureSchema = z.strictObject({
  height: z.int().min(1).max(MAX_SIDE),
  path: z.string().regex(/^\/[\w-][\w./-]*\.webp$/u),
  width: z.int().min(1).max(MAX_SIDE),
});

const inputSchema = z.strictObject({
  apply: z.boolean().default(false),
  maps: z
    .array(
      z.strictObject({
        key: z.string().regex(/^[a-z][a-z-]*$/u),
        language: z.enum(SUPPORTED_LOCALES),
        picture: pictureSchema.nullable(),
        structure: mindMapStructureSchema,
      }),
    )
    .min(1)
    .max(MAX_MAPS),
});

async function seedMaps(request: Request) {
  const input = await readBody(request, inputSchema);
  const result = await seedExampleMindMaps(input);

  if (result.status === "unauthorized") {
    return errors.unauthorized();
  }

  if (result.status === "missingScope" && input.apply) {
    return createErrorResponse({
      code: "SCOPE_REQUIRED",
      message: "This login can only read. Run `pnpm zoonk login` again to add the example maps.",
      status: httpStatus.forbidden,
    });
  }

  if (result.status === "missingScope" || result.status === "forbidden") {
    return errors.forbidden();
  }

  return NextResponse.json(result);
}

export const POST = withApiErrorBoundary("/staff/mind-map-examples", seedMaps);
