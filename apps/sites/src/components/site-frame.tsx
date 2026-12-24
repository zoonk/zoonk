import {
  getSiteLanguages,
  keepToAddress,
  keepToClaim,
  keepToSiteLanguages,
  readSitePage,
  toCompany,
} from "@/lib/site";
import { SiteProvider } from "@/lib/site-provider";
import { getDashboardHref } from "@zoonk/core/brands/sites/dashboard-link";
import { getRequestSite, getRequestTeamSite } from "@zoonk/core/brands/sites/get-site";
import { LearnerFeedbackProvider } from "@zoonk/learner-web/components/feedback/learner-feedback-provider";
import { LearnerProvider } from "@zoonk/learner-web/components/learn/learner-provider";
import { LearnerSpeechProvider } from "@zoonk/learner-web/components/speech/learner-speech-provider";
import { notFound } from "next/navigation";
import { host } from "next/root-params";
import { NoCompany } from "./no-company";
import { SitePalette } from "./site-palette";

/** The company around its pages, once it's known whose address this is. */
export async function SiteFrame({ children }: { children: React.ReactNode }) {
  const [live, waiting, segment] = await Promise.all([
    getRequestSite(),
    getRequestTeamSite(),
    host(),
  ]);

  const site = live ?? waiting;

  if (segment !== "site") {
    notFound();
  }

  if (!site) {
    return <NoCompany />;
  }

  if (!live) {
    await keepToClaim();
  }

  await keepToAddress(site);

  // Until a page is ready, whoever sets it up reads here, in their own language.
  if (site.state === "ready") {
    await keepToSiteLanguages(site);
  }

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
        pages: live?.claimed ? pages : [],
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
