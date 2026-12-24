import "server-only";
import { type OwnChange } from "@zoonk/core/teams/access/define-teams-capability";
import { runOwnCapability } from "@zoonk/core/teams/access/run-own-capability";
import { type TeamsAnswer } from "@zoonk/core/teams/access/teams-answer";
import { appPostRoute, readJsonBody } from "@zoonk/learner-web/lib/http/app-post-route";
import { z } from "zod";

const sentSchema = z.object({ company: z.string(), input: z.unknown() });

type Asked = { company: string; sent: unknown };

/** What a lesson being played sends, with the company its page is at. `run` checks who is asking and what they sent. */
export function lessonRoute(name: string, run: (asked: Asked) => Promise<TeamsAnswer<unknown>>) {
  return appPostRoute(name, async (request): Promise<TeamsAnswer<unknown>> => {
    const sent = sentSchema.safeParse(await readJsonBody(request));

    return sent.success
      ? run({ company: sent.data.company, sent: sent.data.input })
      : { message: "No company", status: "invalid" };
  });
}

/** One change of the person's own. */
export function ownRoute(name: string, capability: OwnChange) {
  return lessonRoute(name, (asked) => runOwnCapability({ capability, ...asked }));
}
