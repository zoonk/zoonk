import { type ContentAudience } from "@zoonk/db";
import { contentIdentityKey } from "../content-country";

export function whatsNewKey({
  audience,
  releaseId,
}: {
  audience: ContentAudience | null;
  releaseId: string;
}): string {
  return contentIdentityKey({ audience, country: null, key: `whats-new:${releaseId}` });
}
