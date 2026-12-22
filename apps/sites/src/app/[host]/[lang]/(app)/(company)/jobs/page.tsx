import { getPublicPageMetadata } from "@/lib/public-page-metadata";
import { getCompanySite, readSitePage } from "@/lib/site";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { Page, PageHeader, PageHeaderContent, PageTitle } from "@zoonk/learn/_components/page";
import { PageNotFound } from "@zoonk/learner-web/components/learn/page-not-found";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const [t, site] = await Promise.all([getExtracted(), getCompanySite()]);
  return getPublicPageMetadata({ path: "/jobs", site, title: t("Jobs") });
}

async function Jobs() {
  const [t, site] = await Promise.all([getExtracted(), getCompanySite()]);
  const { jobs } = await readSitePage(site);

  if (jobs.length === 0) {
    return <PageNotFound />;
  }

  return (
    <Page>
      <PageHeader>
        <PageHeaderContent>
          <PageTitle>{t("Jobs")}</PageTitle>
        </PageHeaderContent>
      </PageHeader>
      <ListGroup>
        {jobs.map((job) => (
          <ListRowLink href={`/jobs/${job.slug}`} key={job.id}>
            <ListRowContent className="py-3">
              <ListRowTitle>{job.title}</ListRowTitle>
              {job.place && <ListRowDescription>{job.place}</ListRowDescription>}
            </ListRowContent>
          </ListRowLink>
        ))}
      </ListGroup>
    </Page>
  );
}

export default function JobsPage() {
  return (
    <Suspense>
      <Jobs />
    </Suspense>
  );
}
