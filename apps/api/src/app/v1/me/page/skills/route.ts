import { withApiErrorBoundary } from "@/lib/api-handler";
import { ownPageWriteResponse } from "@/lib/people/own-page-response";
import { readBody } from "@/lib/request-input";
import { newSkillSchema } from "@zoonk/core/people/profile/inputs";
import { addPageSkill } from "@zoonk/core/people/profile/skills";

async function addSkill(request: Request) {
  return ownPageWriteResponse(await addPageSkill(await readBody(request, newSkillSchema)));
}

export const POST = withApiErrorBoundary("/v1/me/page/skills", addSkill);
