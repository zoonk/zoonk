import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody } from "@/lib/request-input";
import { repairBirthYear } from "@zoonk/core/staff/clear-birth-year";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { NextResponse } from "next/server";
import { z } from "zod";
import { loginRefusal } from "../_utils/login-refusal";

const inputSchema = z.strictObject({ apply: z.boolean().default(false), userId: uuidSchema() });

export const POST = withApiErrorBoundary("/staff/birth-year-repair", async (request: Request) => {
  const result = await repairBirthYear(await readBody(request, inputSchema));

  switch (result.status) {
    case "unauthorized":
    case "forbidden":
    case "missingScope":
      return loginRefusal(result.status);
    case "notFound":
      return errors.notFound("Nobody has that id");
    case "cleared":
    case "notGiven":
    case "preview":
    case "published":
      return NextResponse.json(result);
    default:
      return result satisfies never;
  }
});
