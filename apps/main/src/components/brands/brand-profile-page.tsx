import { CourseArt } from "@/components/catalog-site/course-art";
import { HeroGoal } from "@/components/marketing/hero-goal";
import { PublicPage } from "@/components/public/public-page";
import { StartFreeNote } from "@/components/public/start-free-note";
import { getLocalizedUrl } from "@/lib/metadata/localized-url";
import { breadcrumbJsonLd } from "@/lib/public/structured-data";
import { type BrandProfile } from "@zoonk/core/brands/directory/contract";
import { type BrandOpeningSummary } from "@zoonk/core/brands/openings/contract";
import { listBrandOpenings } from "@zoonk/core/brands/openings/get-openings";
import { BrandMark } from "@zoonk/learner-web/brands/brand-mark";
import { ProfileFollow } from "@zoonk/learner-web/brands/profile-follow";
import { AcademyPartLinks, listAcademyParts } from "@zoonk/learner-web/company/academy-parts";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { JsonLd } from "@zoonk/ui/components/json-ld";
import { Field, Headline, em } from "@zoonk/ui/components/poster-field";
import { CenterHero, SplitHero } from "@zoonk/ui/components/poster-hero";
import { ChevronRightIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { Fragment } from "react";
import { BrandsSiteLink } from "./brands-link";
import { CompanyBox } from "./lazy-company-box";
import "@/components/public/public-site.css";
import "@/components/public/public-catalog.css";

/** Whose page it is, with Follow beside the name, over the question. */
function NameRow({ brand }: { brand: BrandProfile }) {
  return (
    <span className="st-brand-row">
      <b>{brand.name}</b>
      <ProfileFollow brand={brand} className="st-brand-follow" />
    </span>
  );
}

/** What we wrote about its products, for a brand with no page of its own. */
async function BrandCourses({ brand }: { brand: BrandProfile }) {
  const t = await getExtracted();

  return (
    <Field tone="paper">
      <div className="st-wrap st-room">
        <Headline>{t("Courses")}</Headline>
        <ul className="st-brand-courses">
          {brand.courses.map((course) => (
            <li key={course.id}>
              <Link href={`/b/${brand.slug}/c/${course.slug}`}>
                {course.title}
                <ChevronRightIcon aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </Field>
  );
}

function JobLink({ brandSlug, job }: { brandSlug: string; job: BrandOpeningSummary }) {
  return (
    <Link href={`/b/${brandSlug}/jobs/${job.slug}`}>
      <span>
        {job.title}
        {job.place && <small>{job.place}</small>}
      </span>
      <ChevronRightIcon aria-hidden="true" />
    </Link>
  );
}

/** The company's open jobs, each with a plan to get ready for it. */
async function BrandJobs({ brandSlug }: { brandSlug: string }) {
  const [t, jobs] = await Promise.all([getExtracted(), listBrandOpenings(brandSlug)]);

  if (!jobs?.length) {
    return null;
  }

  return (
    <Field id="jobs" tone="paper">
      <div className="st-wrap st-room">
        <Headline>{t("Jobs")}</Headline>
        <ul className="st-brand-courses">
          {jobs.map((job) => (
            <li key={job.id}>
              <JobLink brandSlug={brandSlug} job={job} />
            </li>
          ))}
        </ul>
      </div>
    </Field>
  );
}

/** For someone who works there: the page can be theirs. */
async function BrandClaim({ name }: { name: string }) {
  const t = await getExtracted();

  return (
    <Field aria-labelledby="brand-claim" tone="blue">
      <div className="st-wrap st-center st-brands-close">
        <Headline id="brand-claim">
          {t.rich({
            description:
              "On the page of a brand Zoonk wrote about, to someone who works at that company. {brand} is its name. <em> marks the part on its own line.",
            message: "Work at {brand}? <em>Make this page yours.</em>",
            values: { brand: name, em },
          })}
        </Headline>
        <BrandsSiteLink />
      </div>
    </Field>
  );
}

/** The goal box, with an example about one thing the brand makes. */
async function BrandGoal({ subject }: { subject: string }) {
  const t = await getExtracted();

  return (
    <HeroGoal
      example={t({
        description:
          "The gray example after “I want to” in the box on a brand's page. {product} is something it makes, like “Lumen One”.",
        message: "get started with {product}",
        values: { product: subject },
      })}
    />
  );
}

async function ZoonkBrandHero({ brand }: { brand: BrandProfile }) {
  const t = await getExtracted();
  const subject = brand.products[0]?.name ?? brand.name;

  return (
    <SplitHero
      scene={
        <div className="st-subject">
          <CourseArt
            course={{ imageUrl: null, targetLanguage: null }}
            eager
            sizes="(width < 64rem) 80vw, 560px"
            subject="general"
          />
        </div>
      }
      title={
        <>
          <NameRow brand={brand} />
          {t.rich({
            description:
              "The question on a brand's page. {product} is something it makes, like “Lumen One”. <em> marks the part on its own line.",
            message: "What do you want to do <em>with {product}?</em>",
            values: { em, product: subject },
          })}
        </>
      }
      tone="sky"
    >
      <BrandGoal subject={subject} />
      <p className="st-note">
        {t({
          description:
            "Under the box on the page of a brand that didn't make it. {brand} is the company's name.",
          message: "Made by Zoonk, not by {brand}.",
          values: { brand: brand.name },
        })}
      </p>
    </SplitHero>
  );
}

/** The box for what someone wants to do with what the company makes, in their own words. */
async function CompanyGoal({ brand }: { brand: BrandProfile }) {
  const t = await getExtracted();

  return (
    <CompanyBox
      companySlug={brand.slug}
      example={
        brand.example ??
        t({
          description:
            "The gray example after “I want to” in the box on a brand's page. {product} is something it makes, like “Lumen One”.",
          message: "get started with {product}",
          values: { product: brand.name },
        })
      }
      note={
        <p className="st-note">
          <StartFreeNote />
        </p>
      }
    />
  );
}

/** A company's courses as its own page draws them, then the box. Before it has any, the box leads. */
async function CompanyPage({ brand }: { brand: BrandProfile }) {
  const t = await getExtracted();

  const parts = listAcademyParts({
    academy: brand,
    color: brand.color,
    coursesPath: `/b/${brand.slug}/courses`,
  });

  const hasCourses = parts.length > 0;

  return (
    <>
      <CenterHero
        foot={128}
        lead={brand.line}
        size="hero"
        title={
          <span className="st-brand-top">
            <BrandMark brand={brand} className="st-brand-mark" />
            {brand.name}
          </span>
        }
        tone="violet"
      >
        <div className="st-brand-ways">
          <ProfileFollow brand={brand} className="st-brand-follow" />
          {hasCourses && <AcademyPartLinks shelves={brand.shelves} />}
        </div>
        {!hasCourses && <CompanyGoal brand={brand} />}
      </CenterHero>
      {hasCourses && (
        <>
          <Field tone="paper">
            <div className="st-wrap st-room st-academy">
              {parts.map(({ content, id }) => (
                <Fragment key={id}>{content}</Fragment>
              ))}
            </div>
          </Field>
          <Field tone="violet">
            <div className="st-wrap st-center st-room">
              <Headline>
                {t({
                  description:
                    "Under a company's courses, over a box where someone writes what they want to do instead.",
                  message: "Something else in mind?",
                })}
              </Headline>
              <CompanyGoal brand={brand} />
            </div>
          </Field>
        </>
      )}
    </>
  );
}

/** A company's courses and box, or, for a brand nobody claimed, a goal of the visitor's own. */
export async function BrandProfilePage({ brand }: { brand: BrandProfile }) {
  const [t, language] = await Promise.all([getExtracted(), getAppLocale()]);
  const pathname = `/b/${brand.slug}`;
  const isCompany = brand.kind === "company";

  return (
    <PublicPage ownStart pathname={pathname} tone={isCompany ? "violet" : "sky"}>
      <JsonLd
        items={[
          breadcrumbJsonLd([
            { name: t("Brands"), url: getLocalizedUrl({ href: "/brands", language }) },
            { name: brand.name, url: getLocalizedUrl({ href: pathname, language }) },
          ]),
        ]}
      />
      {isCompany ? <CompanyPage brand={brand} /> : <ZoonkBrandHero brand={brand} />}
      {brand.courses.length > 0 && <BrandCourses brand={brand} />}
      {isCompany && <BrandJobs brandSlug={brand.slug} />}
      {brand.url && (
        <Field tone="paper">
          <p className="st-wrap st-center st-room">
            <a className="st-more" href={brand.url}>
              {t({
                description: "A link to the company's own learning site. {brand} is its name.",
                message: "Go to {brand}’s own page",
                values: { brand: brand.name },
              })}
              <ChevronRightIcon aria-hidden="true" />
            </a>
          </p>
        </Field>
      )}
      {!isCompany && <BrandClaim name={brand.name} />}
    </PublicPage>
  );
}
