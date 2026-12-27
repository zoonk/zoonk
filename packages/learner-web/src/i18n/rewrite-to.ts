import { type NextRequest, NextResponse } from "next/server";

/** Moves an answered request to another page at the same address, keeping next-intl's headers. */
export function rewriteTo({
  getPathname,
  request,
  response,
}: {
  /** Null leaves the request where it is. `resolved` always starts with its language. */
  getPathname: (resolved: string, request: NextRequest) => string | null;
  request: NextRequest;
  response: NextResponse;
}): NextResponse | null {
  const resolvedUrl = new URL(response.headers.get("x-middleware-rewrite") ?? request.url);
  const pathname = getPathname(resolvedUrl.pathname, request);

  if (!pathname) {
    return null;
  }

  resolvedUrl.pathname = pathname;

  const headers = new Headers(response.headers);
  headers.delete("x-middleware-next");

  return NextResponse.rewrite(resolvedUrl, { headers });
}
