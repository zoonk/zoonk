import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getPathname, redirect } from "@zoonk/learner-web/i18n/navigation";
import { InlineScript } from "@zoonk/ui/components/inline-script";
import { headers } from "next/headers";

/**
 * Opens another page in this one's place. A `redirect()` once the HTML is streaming fails its
 * Suspense boundary: the browser stays until the page's scripts have loaded, and Next.js can report
 * React error 419. A script in that HTML leaves at once.
 */
export async function SendOn({ href }: { href: "/today" }) {
  const [locale, request] = await Promise.all([getAppLocale(), headers()]);

  if (request.get("sec-fetch-dest") !== "document") {
    redirect({ href, locale });
  }

  return (
    <InlineScript script={`location.replace(${JSON.stringify(getPathname({ href, locale }))})`} />
  );
}
