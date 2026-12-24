import { CompanyHome } from "@/components/company-home";
import { HomeRoom } from "@/components/home-room";
import { UnclaimedState } from "@/components/unclaimed-state";
import { getAcademyName } from "@/lib/academy-name";
import { getPublicPageMetadata } from "@/lib/public-page-metadata";
import { getCompanySite, hasAcademy, readSitePage } from "@/lib/site";
import { getRequestSite } from "@zoonk/core/brands/sites/get-site";
import { isPrivateSite } from "@zoonk/core/brands/sites/private-site";
import { getActiveGoalId } from "@zoonk/core/goals/get-active-goal-id";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { type Metadata } from "next";
import { Suspense } from "react";

/** A page nobody has claimed is named by its company in the tab and nowhere else. */
export async function generateMetadata(): Promise<Metadata> {
  const site = await getRequestSite();

  if (!site?.claimed) {
    return {};
  }

  const locale = await getAppLocale();

  const [title, { page }] = await Promise.all([
    getAcademyName({ company: site.name, locale }),
    readSitePage(site),
  ]);

  return getPublicPageMetadata({
    description: page?.line ?? undefined,
    fullTitle: true,
    path: "/",
    site,
    title,
  });
}

async function Home() {
  const [site, locale] = await Promise.all([getCompanySite(), getAppLocale()]);

  if (!hasAcademy(site)) {
    return <UnclaimedState site={site} />;
  }

  // Someone with a plan here came to go on with it; the box waits at `/start`. A team looking over
  // its academy before it goes live came for that.
  if (!isPrivateSite(site) && (await getActiveGoalId())) {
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
