import { CONNECT_PATH } from "@zoonk/auth/brand-access-contract";
import { decideConnection } from "@zoonk/core/brands/connections/connect-tool";
import { parseFormField } from "@zoonk/utils/form";
import { API_URL } from "@zoonk/utils/url";
import { type NextRequest } from "next/server";
import { COMPANY_FIELD, QUERY_FIELD } from "../../[locale]/connect/answer-form";

function go(location: string): Response {
  return new Response(null, {
    headers: { "Cache-Control": "no-store", Location: location, "Referrer-Policy": "no-referrer" },
    status: 303,
  });
}

function isOwnPage(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  return origin === request.nextUrl.origin || origin === new URL(API_URL).origin;
}

/** Sends the person back to their tool with its answer, or to the page to say why it can't. */
export async function POST(request: NextRequest) {
  if (!isOwnPage(request)) {
    return new Response(null, { status: 403 });
  }

  const form = await request.formData();
  const oauthQuery = parseFormField(form, QUERY_FIELD) ?? "";

  const result = await decideConnection({
    oauthQuery,
    organizationId: form.get("answer") === "cancel" ? null : parseFormField(form, COMPANY_FIELD),
  });

  return go(result.status === "done" ? result.url : `${CONNECT_PATH}?${oauthQuery}`);
}
