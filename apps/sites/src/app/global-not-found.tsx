import { SiteFrame } from "@/components/site-frame";
import { isDashboardPath } from "@/lib/dashboard-path";
import { PATH_HEADER } from "@/lib/path-header";
import { getRequestTeamSite } from "@zoonk/core/brands/sites/get-site";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { routing } from "@zoonk/learner-web/i18n/routing";
import { headers } from "next/headers";
import { Suspense } from "react";
import DashboardLayout from "./[host]/[lang]/dashboard/layout";
import MissingRecord from "./[host]/[lang]/dashboard/not-found";
import MissingPage from "./[host]/[lang]/not-found";
import { SiteBody, SiteDocument } from "./site-document";

export { generateMetadata, viewport } from "./[host]/[lang]/layout";

async function LocalizedNotFound() {
  const [locale, request, site] = await Promise.all([
    getAppLocale(),
    headers(),
    getRequestTeamSite(),
  ]);

  // Only a claimed company's zoonk.app address has a dashboard. Elsewhere the site answers.
  const inDashboard =
    isDashboardPath(request.get(PATH_HEADER) ?? "/") && site?.claimed && !site.custom;

  return (
    <div className="contents" lang={locale}>
      <SiteBody locale={locale}>
        {inDashboard ? (
          <DashboardLayout>
            <MissingRecord />
          </DashboardLayout>
        ) : (
          <SiteFrame>
            <MissingPage />
          </SiteFrame>
        )}
      </SiteBody>
    </div>
  );
}

/** A catch-all page would answer 200, since its first HTML leaves before `notFound()` runs. */
export default function GlobalNotFound() {
  return (
    <SiteDocument locale={routing.defaultLocale}>
      <Suspense fallback={<div className="min-h-dvh" />}>
        <LocalizedNotFound />
      </Suspense>
    </SiteDocument>
  );
}
