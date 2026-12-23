import { safeAsync } from "@zoonk/utils/error";
import { API_URL } from "@zoonk/utils/url";
import { createAuthClient } from "better-auth/client";
import { BETTER_AUTH_BASE_PATH } from "./config";

export const authClient = createAuthClient({ basePath: BETTER_AUTH_BASE_PATH });

export function signOutAppHost() {
  return authClient.signOut();
}

/**
 * The app and central auth can share a database session, so this signs out of both. Only this app's
 * sign-out decides whether it worked: once it succeeds the account is gone here, whatever central
 * auth answered.
 */
export async function endSession(): Promise<boolean> {
  const centralAuthClient = createAuthClient({ baseURL: new URL("/v1/auth", API_URL).href });

  const [{ data }] = await Promise.all([
    safeAsync(signOutAppHost),
    safeAsync(() => centralAuthClient.signOut()),
  ]);

  return Boolean(data && !data.error);
}

/** Signs out and leaves the signed-in page. */
export async function logout() {
  if (await endSession()) {
    globalThis.location.href = "/";
  }
}
