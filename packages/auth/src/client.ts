import { safeAsync } from "@zoonk/utils/error";
import { API_URL } from "@zoonk/utils/url";
import { createAuthClient } from "better-auth/client";
import { BETTER_AUTH_BASE_PATH } from "./config";

export const authClient = createAuthClient({ basePath: BETTER_AUTH_BASE_PATH });

export function signOutAppHost() {
  return authClient.signOut();
}

/**
 * The app and central auth can share a database session, so this signs out of both. Only this
 * app's sign-out decides whether the page reloads: once it succeeds the account is gone here,
 * whatever central auth answered.
 */
export async function logout() {
  const centralAuthClient = createAuthClient({ baseURL: new URL("/v1/auth", API_URL).href });

  const [{ data }] = await Promise.all([
    safeAsync(signOutAppHost),
    safeAsync(() => centralAuthClient.signOut()),
  ]);

  if (data && !data.error) {
    globalThis.location.href = "/";
  }
}
