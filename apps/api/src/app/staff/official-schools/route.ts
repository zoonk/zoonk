import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody } from "@/lib/request-input";
import { officialListStepSchema } from "@zoonk/core/schools/official-schools/keep-official-list";
import { loadSchools } from "@zoonk/core/staff/load-schools";
import { NextResponse } from "next/server";
import { loginRefusal } from "../content-fixes/_utils/response";

export const POST = withApiErrorBoundary("/staff/official-schools", async (request: Request) => {
  const result = await loadSchools(await readBody(request, officialListStepSchema));

  switch (result.status) {
    case "ready": {
      const { status: _status, ...body } = result;
      return NextResponse.json(body);
    }

    case "broken":
      return errors.badRequest(result.message);
    case "forbidden":
    case "missingScope":
    case "unauthorized":
      return loginRefusal(result.status);
    default:
      return result satisfies never;
  }
});
