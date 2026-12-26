import "server-only";
import { randomUUID } from "node:crypto";
import { getAppProtocol } from "@zoonk/utils/origin";
import { isUuid } from "@zoonk/utils/uuid";
import { cookies } from "next/headers";

const ONE_HOUR_IN_SECONDS = 3600;

function getCookieName(id: string) {
  return `zoonk-code-email-${id}`;
}

/**
 * Keeps the email a code was sent to out of the page's address, which request logs, analytics and
 * the browser's history all record. Each sign-in has its own cookie, so two tabs never swap emails.
 */
export async function saveCodeEmail(email: string): Promise<string> {
  const id = randomUUID();
  const cookieStore = await cookies();

  cookieStore.set(getCookieName(id), email, {
    httpOnly: true,
    maxAge: ONE_HOUR_IN_SECONDS,
    path: "/auth",
    sameSite: "lax",
    secure: getAppProtocol() === "https",
  });

  return id;
}

export async function readCodeEmail(id?: string | string[]): Promise<string | null> {
  if (typeof id !== "string" || !isUuid(id)) {
    return null;
  }

  const cookieStore = await cookies();
  return cookieStore.get(getCookieName(id))?.value || null;
}
