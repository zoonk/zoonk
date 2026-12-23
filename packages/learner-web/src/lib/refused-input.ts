import "server-only";
import { getLearnerSession } from "@zoonk/core/users/get-session";
import { logWarning, reportFailure } from "@zoonk/utils/logger";
import { ZodError } from "zod";

function readIssueCodes(error?: Error): Record<string, string> | undefined {
  if (!(error instanceof ZodError)) {
    return undefined;
  }

  return {
    "refused.codes": [...new Set(error.issues.map(({ code }) => code))].toSorted().join(","),
  };
}

/**
 * The app's own screens build what its Server Actions parse, so input an action refuses from a learner
 * or guest is a mismatch between a screen and its contract to hear about, such as a field that lets
 * a learner type more than saving takes. One issue per action, so a newly refused action opens its
 * own. The refusal itself stays in the server's logs: its paths can name fields the caller made up.
 * A caller without a session didn't come from our screens, and anyone can send that in a loop.
 */
export async function logRefusedInput(action: string, error?: Error): Promise<void> {
  if (!(await getLearnerSession())) {
    logWarning(`Refused what a signed-out caller sent: ${action}`, error);
    return;
  }

  reportFailure("Refused what its screen sent", {
    details: error,
    key: action,
    tags: readIssueCodes(error),
  });
}
