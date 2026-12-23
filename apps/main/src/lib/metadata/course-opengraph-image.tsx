import "server-only";
import { getCourseTone } from "@/components/catalog-site/course-tone";
import { getDefaultChapterImage } from "@/lib/catalog/default-images";
import { getCategoryNames } from "@/lib/categories/category";
import { getCourse } from "@zoonk/core/courses/get-course-by-slug";
import { decodeRouteParam } from "@zoonk/core/navigation/decode-route-param";
import { getSubject } from "@zoonk/learn/_components/subject-label";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { isValidCategory } from "@zoonk/utils/categories";
import { DEFAULT_LOCALE, getSupportedLocaleFromLanguage, isValidLocale } from "@zoonk/utils/locale";
import { cacheLife } from "next/cache";
import {
  answerShareCard,
  createCatalogOpenGraphImage,
  readShareCard,
} from "./catalog-opengraph-image";

type CourseRoute = { brandSlug: string; courseSlug: string };
type Course = NonNullable<Awaited<ReturnType<typeof getCourse>>>;

/** The subject over the title, unless the title already says it. */
async function getSubjectName({
  course,
  locale,
}: {
  course: Course;
  locale: string;
}): Promise<string | null> {
  const subject = getSubject(course.categories);

  if (!isValidCategory(subject)) {
    return null;
  }

  const names = await getCategoryNames(locale);
  const label = names[subject];
  const repeatsTitle = label?.toLocaleLowerCase(locale) === course.title.toLocaleLowerCase(locale);

  return label && !repeatsTitle ? label : null;
}

/** The course read's tags expire it when the course changes; its chapter and lesson pages share the entry. */
async function getCourseCard(route: CourseRoute) {
  "use cache";
  cacheLife("catalog");

  const course = await getCourse(route);

  if (!course) {
    return null;
  }

  const locale = getSupportedLocaleFromLanguage(course.language);

  const image = await createCatalogOpenGraphImage({
    fallbackImagePath: getDefaultChapterImage({ categories: course.categories }),
    imageUrl: course.imageUrl,
    language: course.language,
    subject: await getSubjectName({ course, locale }),
    title: course.title,
    tone: getCourseTone({ subject: getSubject(course.categories), title: course.title }),
  });

  return readShareCard(image);
}

/** A course that doesn't exist is sent to the site's card, drawn at build, so made-up slugs keep no image each. */
export async function createCourseOpenGraphImage({
  lang,
  ...route
}: CourseRoute & { lang: string }): Promise<Response> {
  const card = await getCourseCard({
    brandSlug: decodeRouteParam(route.brandSlug),
    courseSlug: decodeRouteParam(route.courseSlug),
  });

  if (!card) {
    const locale = isValidLocale(lang) ? lang : DEFAULT_LOCALE;

    return new Response(null, {
      headers: { Location: getPathname({ href: "/share-card", locale }) },
      status: 307,
    });
  }

  return answerShareCard(card);
}
