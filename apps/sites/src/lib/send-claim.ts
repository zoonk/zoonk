import { postToApp } from "@zoonk/learner-web/lib/http/post-to-app";
import { type FinishedClaim } from "./finish-claim";

/** Without a `proof`, the address they signed in with is the one that counts. Null when it didn't get through. */
export function sendClaim(body: {
  language: string;
  proof?: { email?: string; id: string; method: string; slug: string; token: string };
  slug: string;
}): Promise<FinishedClaim | null> {
  return postToApp<FinishedClaim>({ body, path: "/api/claim" });
}
