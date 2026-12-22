import { SESSION_HINT, SESSION_HINT_COOKIE } from "@zoonk/auth/session-hint";
import { SITE_SESSION_SECONDS } from "@zoonk/auth/site-login";
import { SITE_COOKIE } from "@zoonk/core/brands/sites/request";
import { type NextResponse } from "next/server";

export const STATE_COOKIE = "__Host-zoonk-login";
export const COOKIE_OPTIONS = { httpOnly: true, path: "/", sameSite: "lax", secure: true } as const;

export function signIn(response: NextResponse, token: string) {
  response.headers.set("cache-control", "no-store");
  const options = { ...COOKIE_OPTIONS, maxAge: SITE_SESSION_SECONDS };
  response.cookies.set(SITE_COOKIE, token, options);
  response.cookies.set(SESSION_HINT_COOKIE, SESSION_HINT, { ...options, httpOnly: false });
  return response;
}
