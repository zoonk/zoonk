import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody } from "@/lib/request-input";
import { startOnce } from "@/workflows/_shared/run-token";
import {
  getCurriculaToken,
  loadCurriculaWorkflow,
} from "@/workflows/staff/load-curricula-workflow";
import { releaseSchema } from "@zoonk/core/schools/curricula/official-curricula";
import { LIBRARY_SOURCES, requestCurriculaLoad } from "@zoonk/core/staff/load-curricula";
import { NextResponse } from "next/server";
import { z } from "zod";
import { loginRefusal } from "../content-fixes/_utils/response";

const inputSchema = z
  .strictObject({
    apply: z.boolean().default(false),
    release: releaseSchema.nullable().default(null),
    source: z.enum(LIBRARY_SOURCES),
  })
  .refine(
    ({ apply, release, source }) => !apply || (source === "learning-commons") === Boolean(release),
    {
      error:
        "Learning Commons needs its release, such as v1.18.0. The BNCC and our texts come with ours.",
      path: ["release"],
    },
  );

export const POST = withApiErrorBoundary("/staff/curricula", async (request: Request) => {
  const { apply, ...target } = await readBody(request, inputSchema);
  const result = await requestCurriculaLoad({ apply, ...target });

  switch (result.status) {
    case "preview":
      return NextResponse.json({ loaded: result.loaded });
    case "start":
      return NextResponse.json({
        runId: await startOnce(loadCurriculaWorkflow, [target], getCurriculaToken(target)),
      });
    case "forbidden":
    case "missingScope":
    case "unauthorized":
      return loginRefusal(result.status);
    default:
      return result satisfies never;
  }
});
