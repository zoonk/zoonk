import { withApiErrorBoundary } from "@/lib/api-handler";
import { ownPageWriteResponse } from "@/lib/people/own-page-response";
import { readBody } from "@/lib/request-input";
import { newRoleSchema } from "@zoonk/core/people/profile/inputs";
import { addPageRole } from "@zoonk/core/people/profile/roles";

async function addRole(request: Request) {
  return ownPageWriteResponse(await addPageRole(await readBody(request, newRoleSchema)));
}

export const POST = withApiErrorBoundary("/v1/me/page/roles", addRole);
