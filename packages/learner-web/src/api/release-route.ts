import { getRelease } from "@zoonk/utils/release";

/** Built with the page, so the CDN answers it from the deployment Skew Protection picked. */
export function GET(): Response {
  return new Response(getRelease());
}
