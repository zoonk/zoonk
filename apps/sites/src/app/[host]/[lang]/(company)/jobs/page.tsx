import { CompanyPage } from "@/components/company-page";
import { JobList } from "@/components/job-list";
import { getPublicPageMetadata } from "@/lib/public-page-metadata";
import { getCompanySite, readSitePage } from "@/lib/site";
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
    <CompanyPage list title={t("Jobs")}>
      <JobList jobs={jobs} />
    </CompanyPage>
  );
}

export default function JobsPage() {
  return (
    <Suspense>
      <Jobs />
    </Suspense>
  );
}
