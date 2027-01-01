import {
  getSiteLanguages,
  hasAcademy,
  keepToAddress,
  keepToClaim,
  keepToSiteLanguages,
  readSitePage,
  toCompany,
} from "@/lib/site";
import { SiteProvider } from "@/lib/site-provider";
import { getDashboardHref } from "@zoonk/core/brands/sites/dashboard-link";
import { getRequestTeamSite } from "@zoonk/core/brands/sites/get-site";
import { getVisitedSite } from "@zoonk/core/brands/sites/get-visited-site";
import { isPrivateSite } from "@zoonk/core/brands/sites/private-site";
import { LearnerFeedbackProvider } from "@zoonk/learner-web/components/feedback/learner-feedback-provider";
import { LearnerProvider } from "@zoonk/learner-web/components/learn/learner-provider";
import { LearnerSpeechProvider } from "@zoonk/learner-web/components/speech/learner-speech-provider";
import { notFound } from "next/navigation";
import { host } from "next/root-params";
import { NoCompany } from "./no-company";
import { SitePalette } from "./site-palette";

const NAMELESS = { color: null, logo: null };

/** The company around its pages, once it's known whose address this is. */
export async function SiteFrame({ children }: { children: React.ReactNode }) {
  const [visited, waiting, segment] = await Promise.all([
    getVisitedSite(),
    getRequestTeamSite(),
    host(),
  ]);

  const site = visited ?? waiting;

  // A page no route matches has no segments.
  if (segment && segment !== "site") {
    notFound();
  }

  if (!site) {
    return <NoCompany />;
  }

  const isOpen = visited !== null && (!isPrivateSite(visited) || hasAcademy(visited));

  if (!isOpen) {
    await keepToClaim();
  }

  await keepToAddress(site);

  // Until there's an academy, whoever sets it up reads here, in their own language.
  if (hasAcademy(site)) {
    await keepToSiteLanguages(site);
  }

  const { jobs, products } = await readSitePage(site);

  const pages = [
    ...(products.length > 0 ? (["products"] as const) : []),
    ...(jobs.length > 0 ? (["jobs"] as const) : []),
  ];

  return (
    <SiteProvider
      company={{
        // Whoever proves a website that isn't live yet reads only which one it is.
        ...(isOpen ? toCompany(site) : { ...NAMELESS, name: site.website ?? site.hostname }),
        dashboardHref: getDashboardHref(site.slug),
        languages: getSiteLanguages(site),
        pages: isOpen && site.claimed ? pages : [],
      }}
      searchable={isOpen && hasAcademy(site)}
    >
      <LearnerProvider>
        <LearnerSpeechProvider>
          <LearnerFeedbackProvider>{children}</LearnerFeedbackProvider>
        </LearnerSpeechProvider>
        {isOpen && hasAcademy(site) && (
          <SitePalette
            company={{
              name: site.name,
              slug: site.slug,
              takesQuestions: site.claimed && !isPrivateSite(site),
            }}
          />
        )}
      </LearnerProvider>
    </SiteProvider>
  );
}
