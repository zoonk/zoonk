import { CompanyScreen } from "@/components/brands/company-screen";
import { ProfileMenu } from "@/components/brands/profile-menu";
import { ProfileNotFound } from "@/components/brands/profile-page";
import { getOpeningStaticParams } from "@/data/catalog/catalog-static-params";
import { getBrandProfile } from "@zoonk/core/brands/directory/get-brand-profile";
import { getBrandOpening, listBrandOpenings } from "@zoonk/core/brands/openings/get-openings";
import { listOpeningPeople } from "@zoonk/core/people/public/list-people";
import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";
import { JobClient } from "@zoonk/learner-web/company/job-client";
import { getNotFoundMetadata } from "@zoonk/learner-web/components/errors/not-found-page";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { MENU_URLS } from "@zoonk/learner-web/lib/menu-urls";
import { OpeningPeople } from "@zoonk/learner-web/people/opening-people";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/b/[brandSlug]/jobs/[openingSlug]">;

/** The same for everyone, so a missing job answers a real 404; preparing reads who asks. */
export const ensureStatic = "navigation";

/** One static answer, as a course's page is, so it reads its address outside any boundary. */
export const instant = { unstable_disableValidation: true };

export function generateStaticParams() {
  return getOpeningStaticParams();
}

async function readJob(params: Props["params"]) {
  const { brandSlug, lang, openingSlug } = await params;
  const language = getSupportedLocaleFromLanguage(lang);

  const [brand, job, open] = await Promise.all([
    getBrandProfile({ brandSlug, language }),
    getBrandOpening({ brandSlug, language, openingSlug }),
    listBrandOpenings(brandSlug),
  ]);

  return { brand, hasOpenJobs: Boolean(open?.length), job, language };
}

/** The company's own page is the one search engines show: this is the same job again. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { brand, job } = await readJob(params);

  if (!brand || !job) {
    return getNotFoundMetadata();
  }

  const t = await getExtracted();

  return {
    description: t(
      "Get ready for this job at {brand} with a short plan of lessons and a practice interview.",
      { brand: brand.name },
    ),
    robots: { follow: true, index: false },
    title: t({
      description:
        "[job-at-company] A search result's title for a company's job. {job} is its title.",
      message: "{job} at {brand}",
      values: { brand: brand.name, job: job.title },
    }),
  };
}

export default async function JobPage({ params }: Props) {
  const { brand, hasOpenJobs, job, language } = await readJob(params);

  if (!brand || !job) {
    return <ProfileNotFound />;
  }

  const people = await listOpeningPeople({ brandSlug: brand.slug, openingSlug: job.slug });

  return (
    <CompanyScreen company={brand}>
      <LearnPageBar back={{ href: `/b/${brand.slug}/jobs`, label: brand.name }} title={job.title}>
        <ProfileMenu name={job.title} path={`/b/${brand.slug}/jobs/${job.slug}`} site={null} />
      </LearnPageBar>
      <JobClient
        companySlug={brand.slug}
        isInApp
        job={job}
        people={<OpeningPeople people={people} />}
        jobsHref={hasOpenJobs ? `/b/${brand.slug}/jobs` : null}
        upgradeHref={getPathname({ href: MENU_URLS.subscription, locale: language })}
      />
    </CompanyScreen>
  );
}
