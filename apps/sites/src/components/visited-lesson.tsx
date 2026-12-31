import { getPublicPageMetadata } from "@/lib/public-page-metadata";
import { readVisitedLesson } from "@/lib/visited-lesson";
import { getPageLessonTitle } from "@zoonk/core/brands/lessons/company-course";
import { isPrivateSite } from "@zoonk/core/brands/sites/private-site";
import { CompanyLessonPage } from "@zoonk/learner-web/company/company-lesson-page";
import { CompanyLessonSkeleton } from "@zoonk/learner-web/company/company-lesson-skeleton";
import { getLessonHref } from "@zoonk/learner-web/company/lesson-href";
import { getLessonJsonLd } from "@zoonk/learner-web/company/lesson-json-ld";
import { getLessonDescription } from "@zoonk/learner-web/company/lesson-words";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getPathname, redirect } from "@zoonk/learner-web/i18n/navigation";
import { JsonLd } from "@zoonk/ui/components/json-ld";
import { type Metadata } from "next";
import { Suspense } from "react";
import { CompanyLook } from "./company-look";

type LessonParams = Parameters<typeof readVisitedLesson>[0];

const HOME = "";

export async function getVisitedLessonMetadata(params: LessonParams): Promise<Metadata> {
  const { page, site } = await readVisitedLesson(params);

  if (!page) {
    return { robots: { index: false } };
  }

  const { course, lesson, place, slugs } = page;
  const toHref = (courseSlug: string) => getLessonHref({ courseSlug, home: HOME, place });

  return getPublicPageMetadata({
    description: getLessonDescription(lesson),
    path: toHref(course.slug),
    paths: Object.fromEntries(
      Object.entries(slugs).map(([language, slug]) => [language, toHref(slug)]),
    ),
    shared: { lesson: course.slug, place: String(place) },
    site,
    title: getPageLessonTitle({ course, lesson }),
  });
}

async function Lesson({ params }: { params: LessonParams }) {
  const [{ isHere, page, site }, locale] = await Promise.all([
    readVisitedLesson(params),
    getAppLocale(),
  ]);

  // Its address may be on a box or a poster, so a lesson that left opens what the company has instead.
  if (!page) {
    return redirect({ href: "/", locale });
  }

  const { course, lesson, place } = page;
  const href = getLessonHref({ courseSlug: course.slug, home: HOME, place });

  if (!isHere) {
    return redirect({ href, locale });
  }

  const { canonicalHost, name, slug } = site;
  const origin = `https://${canonicalHost}`;

  return (
    <>
      <JsonLd
        items={[
          getLessonJsonLd({
            company: { name, url: origin },
            course,
            lesson: { ...lesson, title: getPageLessonTitle({ course, lesson }) },
            url: `${origin}${getPathname({ href, locale })}`,
          }),
        ]}
      />
      <CompanyLessonPage
        company={{ name, slug }}
        counts={site.claimed && !isPrivateSite(site)}
        home={HOME}
        page={page}
      />
    </>
  );
}

export function VisitedLesson({ params }: { params: LessonParams }) {
  return (
    <CompanyLook>
      <Suspense fallback={<CompanyLessonSkeleton />}>
        <Lesson params={params} />
      </Suspense>
    </CompanyLook>
  );
}
