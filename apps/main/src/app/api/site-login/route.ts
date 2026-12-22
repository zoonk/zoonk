import { getSafeAppRelativePath } from "@zoonk/core/auth/ott-redirect";
import { continueToSite, getSiteConsent } from "@zoonk/core/brands/sites/consent";
import { isSameOriginRequest } from "@zoonk/learner-web/lib/http/is-same-origin-request";
import { isLocalhostSupported } from "@zoonk/utils/environment";
import { type NextRequest } from "next/server";

function go(location: string) {
  return new Response(null, {
    headers: { "cache-control": "no-store", location, "referrer-policy": "no-referrer" },
    status: 303,
  });
}

function returnOrigin({ hostname, origin }: { hostname: string; origin: string | null }) {
  if (origin && URL.canParse(origin)) {
    const url = new URL(origin);

    if (
      url.hostname === hostname &&
      isLocalhostSupported() &&
      hostname.endsWith(".localhost") &&
      ["http:", "https:"].includes(url.protocol)
    ) {
      return url.origin;
    }

    if (
      process.env.VERCEL_ENV === "preview" &&
      url.protocol === "https:" &&
      (url.hostname.endsWith("-zoonk.vercel.app") || url.hostname === "sites.zoonk.dev")
    ) {
      return url.origin;
    }
  }

  return `https://${hostname}`;
}

async function finish(
  request: NextRequest,
  confirmation?: { organizationId: string; userId: string },
) {
  const params = request.nextUrl.searchParams;
  const hostname = params.get("host") ?? "";
  const state = params.get("state");
  const challenge = params.get("challenge");
  const consent = await getSiteConsent(hostname);

  if (!consent) {
    return new Response(null, { status: 404 });
  }

  if (consent.status === "login") {
    return go(
      `/login?next=${encodeURIComponent(request.nextUrl.pathname + request.nextUrl.search)}`,
    );
  }

  if (consent.site.subscribed && !consent.consented && !confirmation) {
    return go(`/continue${request.nextUrl.search}`);
  }

  const oauth = state && challenge ? { challenge, state } : undefined;
  const result = await continueToSite({ confirmation, hostname, oauth });

  if (!result) {
    return new Response(null, { status: 403 });
  }

  const next = getSafeAppRelativePath(params.get("next")) ?? "/today";

  if (result.code && state) {
    const callback = new URL("/auth/callback", `https://${consent.site.hostname}`);
    callback.search = new URLSearchParams({ code: result.code, state }).toString();
    return go(callback.href);
  }

  if (params.get("main") === "1") {
    return go(next);
  }

  const origin = returnOrigin({ hostname: consent.site.hostname, origin: params.get("origin") });
  return go(new URL(next, origin).href);
}

export function GET(request: NextRequest) {
  return finish(request);
}

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request.headers)) {
    return new Response(null, { status: 403 });
  }

  const data = await request.formData();

  const organizationId = data.get("organizationId");
  const userId = data.get("userId");

  if (typeof organizationId !== "string" || typeof userId !== "string") {
    return new Response(null, { status: 400 });
  }

  return finish(request, { organizationId, userId });
}
