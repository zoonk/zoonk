import { CompanyHome } from "@/components/company-home";
import { HomeRoom } from "@/components/home-room";
import { UnclaimedState } from "@/components/unclaimed-state";
import { getPublicPageMetadata } from "@/lib/public-page-metadata";
import { getCompanySite, readSitePage } from "@/lib/site";
import { getRequestSite } from "@zoonk/core/brands/sites/get-site";
import { getActiveGoalId } from "@zoonk/core/goals/get-active-goal-id";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

/** A page nobody has claimed is named by its company in the tab and nowhere else. */
export async function generateMetadata(): Promise<Metadata> {
  const site = await getRequestSite();

  if (!site?.claimed) {
    return {};
  }

  const [t, { page }] = await Promise.all([getExtracted(), readSitePage(site)]);

  return getPublicPageMetadata({
    description: t({
      description:
        "The line under a company's page in search results and link previews. {company} is its name, like “Halden Bikes”.",
      message:
        "Say what you want to do and {company} gives you a short plan, with a first lesson you can start now.",
      values: { company: site.name },
    }),
    fullTitle: true,
    path: "/",
    site,
    title: page ? `${page.question} | ${site.name}` : site.name,
  });
}

async function Home() {
  const [site, locale] = await Promise.all([getCompanySite(), getAppLocale()]);

  if (site.state !== "ready") {
    return <UnclaimedState site={site} />;
  }

  // Someone with a plan here came to go on with it; the box waits at `/start`.
  if (await getActiveGoalId()) {
    redirect({ href: "/today", locale });
  }

  return <CompanyHome site={site} />;
}

export default function SitePage() {
  return (
    <Suspense fallback={<HomeRoom />}>
      <Home />
    </Suspense>
  );
}
