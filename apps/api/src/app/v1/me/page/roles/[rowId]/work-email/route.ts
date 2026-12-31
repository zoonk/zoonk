import { withApiErrorBoundary } from "@/lib/api-handler";
import { pageRowPathParamsSchema } from "@/lib/openapi/schemas/people";
import { workEmailProofResponse } from "@/lib/people/own-page-response";
import { readBody, readPathParams } from "@/lib/request-input";
import { workEmailProofInputSchema } from "@zoonk/core/people/proof/contract";
import { proveWorkEmail } from "@zoonk/core/people/proof/work-email";

async function prove(
  request: Request,
  context: RouteContext<"/v1/me/page/roles/[rowId]/work-email">,
) {
  const [input, { rowId }] = await Promise.all([
    readBody(request, workEmailProofInputSchema),
    readPathParams(context, pageRowPathParamsSchema),
  ]);

  return workEmailProofResponse(await proveWorkEmail({ ...input, roleId: rowId }));
}

export const PUT = withApiErrorBoundary("/v1/me/page/roles/[rowId]/work-email", prove);
