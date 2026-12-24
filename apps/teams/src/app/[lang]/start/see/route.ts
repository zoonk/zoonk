import { getRequestPlace } from "@/lib/request-place";
import { NEED_PARAM, START_PATH } from "@/lib/site-paths";
import { toLawPlace } from "@/lib/visit";
import { VISIT_COOKIE, VISIT_SECONDS } from "@/lib/visit-cookie";
import { getBrowserOrigin } from "@zoonk/core/auth/ott-login-route";
import { decideNeed } from "@zoonk/core/teams/try/decide-need";
import { type Visit, toNeed } from "@zoonk/core/teams/try/tried";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { isSameOriginRequest } from "@zoonk/learner-web/lib/http/is-same-origin-request";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { cookies } from "next/headers";
import { type NextRequest } from "next/server";

const SEE_OTHER = 303;

/**
 * Reads one sentence at a press of the box, and sends the browser to what it opens. Only a form of ours gets
 * here: an address that's opened, by a person or a crawler, never does.
 */
export async function POST(request: NextRequest, { params }: RouteContext<"/[lang]/start/see">) {
  if (!isSameOriginRequest(request.headers)) {
    return new Response(null, { status: 403 });
  }

  const [{ lang }, form, place] = await Promise.all([
    params,
    request.formData(),
    getRequestPlace(),
  ]);

  const typed = form.get(NEED_PARAM);
  const need = toNeed(typeof typed === "string" ? typed : "");
  const locale = getSupportedLocaleFromLanguage(lang);
  const tried = await decideNeed({ locale, need, place: toLawPlace(place) });

  if (tried) {
    const visit: Visit = { need, tried };
    const jar = await cookies();

    jar.set(VISIT_COOKIE, JSON.stringify(visit), {
      httpOnly: true,
      maxAge: VISIT_SECONDS,
      path: "/",
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
  }

  const path = getPathname({
    href: { pathname: START_PATH, query: need ? { [NEED_PARAM]: need } : {} },
    locale,
  });

  return new Response(null, {
    headers: {
      "Cache-Control": "no-store",
      Location: new URL(path, getBrowserOrigin(request)).href,
    },
    status: SEE_OTHER,
  });
}
