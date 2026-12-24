import { postToApp } from "@zoonk/learner-web/lib/http/post-to-app";
import { type z } from "zod";
import { type finishSchema } from "./claim-fields";
import { type FinishedClaim } from "./finish-claim";

/** Null when it didn't get through. */
export function sendClaim(body: z.infer<typeof finishSchema>): Promise<FinishedClaim | null> {
  return postToApp<FinishedClaim>({ body, path: "/api/claim" });
}
