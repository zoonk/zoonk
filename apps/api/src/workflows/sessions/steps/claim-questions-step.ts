import {
  type ClaimQuestionsRequest,
  requestClaimQuestionsFor,
} from "@zoonk/core/lookahead/claim-questions";

export async function requestClaimQuestionsStep(
  input: Parameters<typeof requestClaimQuestionsFor>[0],
): Promise<ClaimQuestionsRequest> {
  "use step";

  return requestClaimQuestionsFor(input);
}
