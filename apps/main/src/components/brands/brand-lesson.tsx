import { type BrandParams, readBrand } from "@/lib/brands/read-brand";
import { getPageLessonTitle } from "@zoonk/core/brands/lessons/course-lessons";
import { getCompanyLesson } from "@zoonk/core/brands/lessons/get-company-lesson";
import { CompanyLessonPage } from "@zoonk/learner-web/company/company-lesson-page";
import { getLessonHref } from "@zoonk/learner-web/company/lesson-href";
import { getLessonDescription } from "@zoonk/learner-web/company/lesson-words";
import {
  NotFoundPage,
  getNotFoundMetadata,
} from "@zoonk/learner-web/components/errors/not-found-page";
import { TaskNotFound } from "@zoonk/learner-web/components/learn/task-not-found";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { type Metadata } from "next";

type LessonParams = BrandParams & Promise<{ courseSlug: string; lessonSlug?: string }>;

async function readLesson(params: LessonParams) {
  const [{ courseSlug, lessonSlug = null }, { brand, language }] = await Promise.all([
    params,
    readBrand(params),
  ]);

  const page = brand?.isClaimed
    ? await getCompanyLesson({ courseSlug, language, lessonSlug, organizationId: brand.id })
    : null;

  return { brand, courseSlug, language, page };
}

/** The company's own site has the one search engines show: this is the same lesson again. */
export async function getBrandLessonMetadata(params: LessonParams): Promise<Metadata> {
  const { page } = await readLesson(params);

  return page
    ? {
        description: getLessonDescription(page.lesson),
        robots: { follow: true, index: false },
        title: getPageLessonTitle(page),
      }
    : getNotFoundMetadata();
}

export async function BrandLesson({ params }: { params: LessonParams }) {
  const { brand, courseSlug, language, page } = await readLesson(params);

  if (!brand) {
    return (
      <NotFoundPage>
        <TaskNotFound />
      </NotFoundPage>
    );
  }

  const home = `/b/${brand.slug}`;

  // A lesson that left opens its course, or what the company has instead.
  if (!page) {
    return redirect({ href: `${home}/courses/${courseSlug}`, locale: language });
  }

  if (!page.isHere) {
    return redirect({ href: getLessonHref({ ...page.address, home }), locale: language });
  }

  return (
    <CompanyLessonPage
      company={{ name: brand.name, slug: brand.slug }}
      counts
      home={home}
      page={page}
    />
  );
}
