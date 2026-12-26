import "server-only";
import { type ChangeCapability } from "@zoonk/core/schools/access/define-school-capability";
import { changeSchool } from "@zoonk/core/schools/access/run-school-capability";
import { appPostRoute, readJsonBody } from "@zoonk/learner-web/lib/http/app-post-route";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";

/** A route whose address ends in one of `capabilities`, each by its own name, and which makes that change. */
export function changeRoute(route: string, capabilities: readonly ChangeCapability[]) {
  const changes = new Map(capabilities.map((change) => [change.name, change]));

  return appPostRoute<{ change: string }>(route, async (request, { change }) => {
    const capability = changes.get(change);
    const sent = capability?.input.safeParse(await readJsonBody(request));

    if (!capability || !sent?.success) {
      if (sent?.error) {
        await logRefusedInput(route, sent.error);
      }

      return { status: "invalid" };
    }

    return changeSchool(capability, sent.data);
  });
}
