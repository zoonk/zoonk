import "server-only";
import { redirect } from "next/navigation";

function isAddress(url: string): url is `${string}://${string}` {
  return URL.canParse(url);
}

/**
 * Sends whoever pressed to another site, or loads a page of this one anew, from inside the Server Action. An address handed
 * back for the browser to open would come with the whole page drawn again whenever the action
 * changed something, and Safari and Firefox cut that answer off as they leave, which React shows as
 * the error page. A redirect's answer holds no page. The caller passes the rejection on with
 * `unstable_rethrow`, and stays busy until the other page answers.
 */
export function leaveFromAction(url: string): never {
  if (!isAddress(url)) {
    throw new Error("An action can only leave for a whole address");
  }

  redirect(url);
}
