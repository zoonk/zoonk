import { withApiErrorBoundary } from "@/lib/api-handler";
import { ownPageWriteResponse } from "@/lib/people/own-page-response";
import { readBody } from "@/lib/request-input";
import { newProjectSchema } from "@zoonk/core/people/profile/inputs";
import { addPageProject } from "@zoonk/core/people/profile/projects";

async function addProject(request: Request) {
  return ownPageWriteResponse(await addPageProject(await readBody(request, newProjectSchema)));
}

export const POST = withApiErrorBoundary("/v1/me/page/projects", addProject);
