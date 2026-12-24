import "server-only";
import { type OwnChange } from "@zoonk/core/teams/access/define-teams-capability";
import { runOwnCapability } from "@zoonk/core/teams/access/run-own-capability";
import { type TeamsAnswer } from "@zoonk/core/teams/access/teams-answer";
import { appPostRoute, readJsonBody } from "@zoonk/learner-web/lib/http/app-post-route";
import { z } from "zod";

const sentSchema = z.object({ company: z.string(), input: z.unknown() });

/**
 * What a lesson being played sends: one change of the person's own, with the company its page is at. The
 * capability reads the input by its own shape and checks who is asking.
 */
export function ownRoute(name: string, capability: OwnChange) {
  return appPostRoute(name, async (request): Promise<TeamsAnswer<unknown>> => {
    const sent = sentSchema.safeParse(await readJsonBody(request));

    return sent.success
      ? runOwnCapability({ capability, company: sent.data.company, sent: sent.data.input })
      : { message: "No company", status: "invalid" };
  });
}
