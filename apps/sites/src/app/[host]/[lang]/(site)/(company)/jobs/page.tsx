import { getPublicPageMetadata } from "@/lib/public-page-metadata";
import { getCompanySite, readSitePage } from "@/lib/site";
import { JobRows } from "@zoonk/learner-web/company/job-rows";
import { CompanyPageMain, CompanyPageTitle } from "@zoonk/ui/patterns/company-page/company-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const [t, site] = await Promise.all([getExtracted(), getCompanySite()]);
  return getPublicPageMetadata({ path: "/jobs", site, title: t("Jobs") });
}

async function Jobs() {
  const [t, site] = await Promise.all([getExtracted(), getCompanySite()]);
  const { jobs } = await readSitePage(site);

  if (jobs.length === 0) {
    notFound();
  }

  return (
    <CompanyPageMain>
      <CompanyPageTitle>{t("Jobs")}</CompanyPageTitle>
      <JobRows home="" jobs={jobs} />
    </CompanyPageMain>
  );
}

export default function JobsPage() {
  return (
    <Suspense>
      <Jobs />
    </Suspense>
  );
}
