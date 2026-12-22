import { listCourseEditionLinks } from "@zoonk/core/courses/list-published-course-editions";
import { getCourseHref } from "@zoonk/learner-web/data/courses/course-href";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { LineMarker } from "@zoonk/ui/components/line-marker";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { getLanguageNameInSentence } from "@zoonk/utils/languages";
import { type SupportedLocale, getContentLocale } from "@zoonk/utils/locale";
import { LanguagesIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

export async function EditionNotice({
  courseId,
  locale,
}: {
  courseId: string;
  locale: SupportedLocale;
}) {
  const [t, editions] = await Promise.all([getExtracted(), listCourseEditionLinks(courseId)]);
  const edition = editions.find((item) => getContentLocale(item.language) === locale);

  if (!edition) {
    return null;
  }

  return (
    <Link className="st-card st-edition" href={getCourseHref(edition)}>
      <LineMarker>
        <LanguagesIcon aria-hidden="true" className="text-muted-foreground size-4" />
      </LineMarker>
      <span className="flex-1">
        {t("This course is also in {language}.", {
          language: getLanguageNameInSentence({
            targetLanguage: edition.language,
            userLanguage: locale,
          }),
        })}
      </span>
      <RowChevron />
    </Link>
  );
}
