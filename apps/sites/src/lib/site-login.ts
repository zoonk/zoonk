import { SESSION_HINT, SESSION_HINT_COOKIE } from "@zoonk/auth/session-hint";
import { SITE_COOKIE } from "@zoonk/core/brands/sites/request";
import { type NextResponse } from "next/server";

export const STATE_COOKIE = "__Host-zoonk-login";
export const COOKIE_OPTIONS = { httpOnly: true, path: "/", sameSite: "lax", secure: true } as const;

export function signIn(response: NextResponse, token: string) {
  response.headers.set("cache-control", "no-store");
  response.cookies.set(SITE_COOKIE, token, COOKIE_OPTIONS);
  response.cookies.set(SESSION_HINT_COOKIE, SESSION_HINT, { ...COOKIE_OPTIONS, httpOnly: false });
  return response;
}
