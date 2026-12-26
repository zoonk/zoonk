import { type NextResponse } from "next/server";

/**
 * next-intl's middleware reads the language somebody picked from its cookie, and would also save one
 * whenever a page opens in another. Only `rememberLocale` may. It's the only cookie the middleware
 * sets, so its cookie headers go.
 */
export function dropLocaleCookie(response: NextResponse): void {
  response.headers.delete("set-cookie");
  response.headers.delete("x-middleware-set-cookie");
}
