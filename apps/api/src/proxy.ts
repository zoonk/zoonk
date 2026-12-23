import { errors } from "@/lib/api-errors";
import { AUTH_BASE_PATH } from "@/lib/auth-base-path";
import { CLIENT_HEADER, UPDATE_HEADER, UPDATE_REQUIRED, needsUpdate } from "@/lib/client-update";
import { isCorsAllowedOrigin } from "@zoonk/utils/origin";
import { API_URL } from "@zoonk/utils/url";
import { type NextRequest, NextResponse } from "next/server";

/**
 * `Date` is exposed so a client times a run's events by the server's clock, and
 * `Content-Disposition` so a page saving a download keeps the file name the API gave it.
 */
const corsHeaders = {
  "Access-Control-Allow-Credentials": "true",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
  "Access-Control-Expose-Headers": "Date, Content-Disposition",
  "Access-Control-Max-Age": "86400",
};

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const API_ORIGIN = new URL(API_URL).origin;

/** Better Auth validates its own routes. */
function isBetterAuthRoute({ nextUrl: { pathname } }: NextRequest): boolean {
  return pathname === AUTH_BASE_PATH || pathname.startsWith(`${AUTH_BASE_PATH}/`);
}

/**
 * A bearer token is the request's only credential. Better Auth's answers set session cookies, and a
 * client that keeps them would be asked for an Origin, or signed in by them when its token is invalid.
 */
function hasIgnoredCookies(request: NextRequest): boolean {
  const hasBearerToken = /^bearer /iu.test(request.headers.get("authorization") ?? "");
  return request.headers.has("cookie") && hasBearerToken && !isBetterAuthRoute(request);
}

function requiresSameOrigin(request: NextRequest): boolean {
  return (
    request.headers.has("cookie") &&
    !SAFE_METHODS.has(request.method) &&
    !isBetterAuthRoute(request) &&
    !hasIgnoredCookies(request)
  );
}

function passToRoute(request: NextRequest): NextResponse {
  if (!hasIgnoredCookies(request)) {
    return NextResponse.next();
  }

  const headers = new Headers(request.headers);
  headers.delete("cookie");

  return NextResponse.next({ request: { headers } });
}

/**
 * Behind Portless the reached origin is the internal port, while the main app's server-to-server
 * calls name the public URL.
 */
function isApiOrigin(request: NextRequest, origin: string | null): boolean {
  return origin === request.nextUrl.origin || origin === API_ORIGIN;
}

function answer(request: NextRequest): NextResponse {
  const origin = request.headers.get("origin");

  if (requiresSameOrigin(request) && !isApiOrigin(request, origin)) {
    return errors.forbidden("Same-origin request required");
  }

  // Requests that reach here without an origin use a safe method, guest auth, or bearer auth.
  if (!origin) {
    return passToRoute(request);
  }

  const isAllowed = isCorsAllowedOrigin(origin);

  if (request.method === "OPTIONS") {
    return new NextResponse(null, {
      headers: {
        ...(isAllowed && { "Access-Control-Allow-Origin": origin }),
        ...corsHeaders,
        Vary: "Origin",
      },
      status: 204,
    });
  }

  const response = passToRoute(request);
  response.headers.set("Vary", "Origin");

  if (isAllowed) {
    response.headers.set("Access-Control-Allow-Origin", origin);

    Object.entries(corsHeaders).forEach(([key, value]) => {
      response.headers.set(key, value);
    });
  }

  return response;
}

/**
 * An app too old for this API is told on every answer, whatever its status, and never refused. The
 * header is set here because an answer from the CDN's cache runs no route.
 */
export function proxy(request: NextRequest) {
  const response = answer(request);

  if (needsUpdate(request.headers.get(CLIENT_HEADER))) {
    response.headers.set(UPDATE_HEADER, UPDATE_REQUIRED);
  }

  return response;
}

export const config = { matcher: ["/v1/:path*"] };
