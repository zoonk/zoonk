import { FIRST_OPEN_COOKIE } from "@/lib/first-open/first-open-cookie";
import { getSiteLanguages, keepToSiteLanguages, readSitePage, toCompany } from "@/lib/site";
import { SiteProvider } from "@/lib/site-provider";
import { findMovedPrivatePage } from "@zoonk/core/brands/pages/preview";
import { getDashboardHref } from "@zoonk/core/brands/sites/dashboard-link";
import { getRequestSite } from "@zoonk/core/brands/sites/get-site";
import { STAFF_VIEW_PARAM } from "@zoonk/core/brands/sites/request";
import { LearnerFeedbackProvider } from "@zoonk/learner-web/components/feedback/learner-feedback-provider";
import { LearnerProvider } from "@zoonk/learner-web/components/learn/learner-provider";
import { LearnerSpeechProvider } from "@zoonk/learner-web/components/speech/learner-speech-provider";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { host } from "next/root-params";
import { NoCompany } from "./no-company";
import { SitePalette } from "./site-palette";

/** A private link outlives its page's address: it leads to the page wherever that is now. */
async function followPrivatePage(): Promise<void> {
  const [moved, jar] = await Promise.all([findMovedPrivatePage(), cookies()]);

  if (!moved) {
    return;
  }

  const url = new URL(moved);

  if (!jar.has(FIRST_OPEN_COOKIE)) {
    url.searchParams.set(STAFF_VIEW_PARAM, "");
  }

  const rest = `${url.host}${url.pathname}${url.search}`;
  redirect(url.protocol === "https:" ? `https://${rest}` : `http://${rest}`);
}

/** The company around its pages, once it's known whose address this is. */
export async function SiteFrame({ children }: { children: React.ReactNode }) {
  const [site, segment] = await Promise.all([getRequestSite(), host()]);

  if (segment !== "site") {
    notFound();
  }

  if (!site) {
    await followPrivatePage();
    return <NoCompany />;
  }

  await keepToSiteLanguages(site);
  const { jobs, news, products } = await readSitePage(site);

  const pages = [
    ...(products.length > 0 ? (["products"] as const) : []),
    ...(news.length > 0 ? (["news"] as const) : []),
    ...(jobs.length > 0 ? (["jobs"] as const) : []),
  ];

  return (
    <SiteProvider
      company={{
        ...toCompany(site),
        dashboardHref: getDashboardHref(site.slug),
        languages: getSiteLanguages(site),
        pages: site.claimed ? pages : [],
      }}
      searchable={site.state === "ready"}
    >
      <LearnerProvider>
        <LearnerSpeechProvider>
          <LearnerFeedbackProvider>{children}</LearnerFeedbackProvider>
        </LearnerSpeechProvider>
        {site.state === "ready" && <SitePalette companySlug={site.slug} />}
      </LearnerProvider>
    </SiteProvider>
  );
}
