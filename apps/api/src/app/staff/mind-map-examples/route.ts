import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody } from "@/lib/request-input";
import { mindMapStructureSchema } from "@zoonk/ai/tasks/mind-maps/mind-map-schema";
import { seedExampleMindMaps } from "@zoonk/core/staff/seed-example-mind-maps";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { NextResponse } from "next/server";
import { z } from "zod";
import { loginRefusal } from "../content-fixes/_utils/response";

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

  return result.status === "applied" || result.status === "preview"
    ? NextResponse.json(result)
    : loginRefusal(result.status);
}

export const POST = withApiErrorBoundary("/staff/mind-map-examples", seedMaps);
