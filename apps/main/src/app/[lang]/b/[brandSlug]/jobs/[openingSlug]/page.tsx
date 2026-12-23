import { CompanyScreen } from "@/components/brands/company-screen";
import { getOpeningStaticParams } from "@/data/catalog/catalog-static-params";
import { getLocalizedUrl } from "@/lib/metadata/localized-url";
import { getBrandProfile } from "@zoonk/core/brands/directory/get-brand-profile";
import { getBrandOpening, listBrandOpenings } from "@zoonk/core/brands/openings/get-openings";
import { JobClient } from "@zoonk/learner-web/company/job-client";
import {
  NotFoundPage,
  getNotFoundMetadata,
} from "@zoonk/learner-web/components/errors/not-found-page";
import { LearnerProvider } from "@zoonk/learner-web/components/learn/learner-provider";
import { TaskNotFound } from "@zoonk/learner-web/components/learn/task-not-found";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { MENU_URLS } from "@zoonk/learner-web/lib/menu-urls";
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

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { brand, job, language } = await readJob(params);

  if (!brand || !job) {
    return getNotFoundMetadata();
  }

  const t = await getExtracted();

  return {
    alternates: {
      canonical: getLocalizedUrl({ href: `/b/${brand.slug}/jobs/${job.slug}`, language }),
    },
    description: t(
      "Get ready for this job at {brand} with a short plan of lessons and a practice interview.",
      { brand: brand.name },
    ),
    robots: { follow: true, index: job.isOpen },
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
    return (
      <NotFoundPage>
        <TaskNotFound />
      </NotFoundPage>
    );
  }

  return (
    <CompanyScreen company={brand}>
      <LearnerProvider>
        <JobClient
          companySlug={brand.slug}
          job={job}
          jobsHref={hasOpenJobs ? `/b/${brand.slug}#jobs` : null}
          upgradeHref={getPathname({ href: MENU_URLS.subscription, locale: language })}
        />
      </LearnerProvider>
    </CompanyScreen>
  );
}
