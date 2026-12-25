import { FOLLOW_UP_SECRET_HEADER } from "@zoonk/core/follow-ups/follow-up-contract";
import { matchesSharedSecret } from "@zoonk/utils/shared-secret";

export function isFromOurApps(request: Request): boolean {
  return matchesSharedSecret(
    process.env.APP_FOLLOW_UP_SECRET,
    request.headers.get(FOLLOW_UP_SECRET_HEADER),
  );
}
