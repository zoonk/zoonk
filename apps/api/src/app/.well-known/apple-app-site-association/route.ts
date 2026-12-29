import { APPLE_APP_IDS } from "@zoonk/utils/apple-apps";

/** Tells Apple which apps may use this address's passkeys. */
export function GET() {
  return Response.json({ webcredentials: { apps: APPLE_APP_IDS } });
}
