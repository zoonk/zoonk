import { SESSION_HINT, SESSION_HINT_COOKIE } from "@zoonk/auth/session-hint";
import { endSchoolSession } from "@zoonk/core/schools/sessions/end-school-session";
import { SCHOOL_SESSION_COOKIE } from "@zoonk/core/schools/sessions/school-session-token";
import { GET as signIn } from "@zoonk/learner-web/api/auth-callback-route";
import { type NextRequest } from "next/server";

/**
 * An adult signing in ends the child's or the family's session this browser had. A request with both is
 * nobody's, so leaving it there would lock the adult out too.
 */
export async function GET(request: NextRequest) {
  const response = await signIn(request);

  // A login that failed also answers with a redirect. Only one that worked says who's signed in.
  const isSignedIn = response.headers
    .getSetCookie()
    .some((cookie) => cookie.startsWith(`${SESSION_HINT_COOKIE}=${SESSION_HINT};`));

  if (!isSignedIn || !request.cookies.has(SCHOOL_SESSION_COOKIE)) {
    return response;
  }

  await endSchoolSession();

  const headers = new Headers(response.headers);
  headers.append("set-cookie", `${SCHOOL_SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure`);
  return new Response(response.body, { headers, status: response.status });
}
