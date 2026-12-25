import "server-only";
import { type PublishAnswer, toPublishAnswer } from "./publish-answer";
import { publishBrandChanges } from "./publish-brand-changes";

/** What our AI explained for answers people typed goes for good, so it isn't part of a lesson's draft. */
export async function deleteExplanations({
  organizationId,
  placeId,
}: {
  organizationId?: string;
  placeId: unknown;
}): Promise<PublishAnswer> {
  const change = { forget: true, id: placeId, model: "AnswerExplanation" };
  const input = { fixes: [{ changes: [change] }] };
  return toPublishAnswer(await publishBrandChanges({ input, organizationId }));
}
