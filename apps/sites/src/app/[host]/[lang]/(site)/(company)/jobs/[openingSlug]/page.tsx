import { jobJsonLd } from "@/lib/job-json-ld";
import { getPublicPageMetadata } from "@/lib/public-page-metadata";
import { getCompanySite } from "@/lib/site";
import { getBrandOpening, listBrandOpenings } from "@zoonk/core/brands/openings/get-openings";
import { JobClient } from "@zoonk/learner-web/company/job-client";
import { TaskNotFound } from "@zoonk/learner-web/components/learn/task-not-found";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { JsonLd } from "@zoonk/ui/components/json-ld";
import { getMainPageUrl } from "@zoonk/utils/url";
import { type Metadata } from "next";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/jobs/[openingSlug]">;

/** About what a search result shows. */
const MAX_DESCRIPTION = 160;

async function readJob(params: Props["params"]) {
  const [{ openingSlug }, site, language] = await Promise.all([
    params,
    getCompanySite(),
    getAppLocale(),
  ]);

  return { job: await getBrandOpening({ brandSlug: site.slug, language, openingSlug }), site };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { job, site } = await readJob(params);

  return job?.isOpen
    ? getPublicPageMetadata({
        description: job.sections[0]?.lines[0]?.text.slice(0, MAX_DESCRIPTION),
        path: `/jobs/${job.slug}`,
        site,
        title: job.title,
      })
    : { robots: { index: false }, title: job?.title };
}

async function Job({ params }: Pick<Props, "params">) {
  const [{ job, site }, locale] = await Promise.all([readJob(params), getAppLocale()]);
  const open = await listBrandOpenings(site.slug);

  if (!job) {
    return <TaskNotFound />;
  }

  const structured = site.claimed ? jobJsonLd({ company: site, job }) : null;

  return (
    <>
      {structured && <JsonLd items={[structured]} />}
      <JobClient
        companySlug={site.slug}
        job={job}
        jobsHref={open?.length ? "/jobs" : null}
        upgradeHref={getMainPageUrl({ locale, path: "/subscription" })}
      />
    </>
  );
}

export default function JobPage({ params }: Props) {
  return (
    <Suspense>
      <Job params={params} />
    </Suspense>
  );
}
