import { type GenericEndpointContext } from "better-auth";
import { APIError, getSessionFromCtx } from "better-auth/api";

/**
 * The session behind a change only our web pages make. They sign in with their cookie and never
 * send an authorization header, so any other request gets a 401.
 */
export async function requireWebSession(context: GenericEndpointContext) {
  const session = context.getHeader("authorization") ? null : await getSessionFromCtx(context);

  if (!session) {
    throw new APIError("UNAUTHORIZED", { code: "UNAUTHORIZED", message: "Unauthorized" });
  }

  return session;
}
