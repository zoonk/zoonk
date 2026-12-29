import { ADMIN_URL, MAIN_URL } from "@zoonk/utils/url";

/** Tells browsers which other pages may use this address's passkeys: settings and approvals. */
export function GET() {
  return Response.json({ origins: [MAIN_URL, ADMIN_URL].map((url) => new URL(url).origin) });
}
