import { scopeIdentityKey } from "@zoonk/utils/identity-key";
import { isUuid } from "@zoonk/utils/uuid";

const PREFIX = "plan-deepening";

export function getDeepeningLessonIdentityKey({
  anchorId,
  ownerId,
  requestId,
}: {
  anchorId: string;
  ownerId: string;
  requestId: string;
}): string {
  return scopeIdentityKey({ key: `${PREFIX}:${anchorId}:${requestId}`, ownerId });
}

export function getDeepeningAnchorId(key: string): string | null {
  const [visibility, , prefix, anchorId, requestId] = key.split(":");

  return visibility === "private" && prefix === PREFIX && isUuid(anchorId) && isUuid(requestId)
    ? anchorId
    : null;
}
