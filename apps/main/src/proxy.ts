import { type NextRequest, NextResponse } from "next/server";
import { proxyApiRequest } from "./lib/api-proxy";
import { getPersonPathname } from "./lib/people/person-path";

/**
 * Only what a rule can't decide: every run is billed, even in front of a stored page, so
 * `page-routes.ts` has the rest. It reads only the request, since Vercel runs it in every region, far
 * from the database.
 */
export default async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith("/v1")) {
    return proxyApiRequest(request);
  }

  const person = getPersonPathname(request);

  if (!person) {
    return NextResponse.next();
  }

  const url = request.nextUrl.clone();
  url.pathname = person;
  return NextResponse.rewrite(url);
}

/** Next.js reads this without running it, so the languages are written out. */
export const config = {
  matcher: ["/v1/:path*", "/(@.+)", "/:language(en|es|pt|fr|de|it|ja|ko|tr|pl)/(@.+)"],
};
