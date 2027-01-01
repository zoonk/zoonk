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

  const { address, addresses, course, lesson } = page;

  return getPublicPageMetadata({
    description: getLessonDescription(lesson),
    hasText: true,
    path: getLessonHref({ ...address, home: HOME }),
    paths: Object.fromEntries(
      Object.entries(addresses).map(([language, there]) => [
        language,
        getLessonHref({ ...there, home: HOME }),
      ]),
    ),
    shared: { course: course.slug, ...(address.lessonSlug && { lesson: address.lessonSlug }) },
    site,
    title: getPageLessonTitle({ course, lesson }),
  });
}

async function Lesson({ params }: { params: LessonParams }) {
  const [{ courseSlug, page, site }, locale] = await Promise.all([
    readVisitedLesson(params),
    getAppLocale(),
  ]);

  // Its address may be on a box or a poster, so a lesson that left opens its course, or what the
  // company has instead.
  if (!page) {
    return redirect({ href: `/courses/${courseSlug}`, locale });
  }

  const { address, course, lesson } = page;
  const href = getLessonHref({ ...address, home: HOME });

  if (!page.isHere) {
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
