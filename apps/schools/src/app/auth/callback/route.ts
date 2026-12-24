import { endSchoolSession } from "@zoonk/core/schools/sessions/end-school-session";
import { SCHOOL_SESSION_COOKIE } from "@zoonk/core/schools/sessions/school-session-token";
import { GET as signIn } from "@zoonk/learner-web/api/auth-callback-route";
import { type NextRequest } from "next/server";

const FIRST_ERROR = 400;

/**
 * An adult signing in ends the child's or the family's session this browser had. A request with both is
 * nobody's, so leaving it there would lock the adult out too.
 */
export async function GET(request: NextRequest) {
  const response = await signIn(request);

  if (!request.cookies.has(SCHOOL_SESSION_COOKIE) || response.status >= FIRST_ERROR) {
    return response;
  }

  await endSchoolSession();

  const headers = new Headers(response.headers);
  headers.append("set-cookie", `${SCHOOL_SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure`);
  return new Response(response.body, { headers, status: response.status });
}
