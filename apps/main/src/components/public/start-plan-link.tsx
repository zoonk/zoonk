import { Link } from "@/i18n/navigation";
import { getCourseStartHref } from "@/lib/public/public-hrefs";
import { getExtracted } from "next-intl/server";
import { PageStartDestination } from "./page-start";
import { getSecondaryStartControlClassName, getStartControlClassName } from "./public-start";

/**
 * Opening the start page creates nothing, so a prefetch is harmless; `nofollow` keeps crawlers on the
 * indexed pages, since the start page isn't one.
 */
export async function StartPlanLink({
  chapterId,
  courseId,
  secondary = false,
}: {
  chapterId?: string | null;
  courseId: string;
  secondary?: boolean;
}) {
  const t = await getExtracted();
  const href = getCourseStartHref({ chapterId, courseId });

  return (
    <>
      <PageStartDestination href={href} />

      <Link
        className={secondary ? getSecondaryStartControlClassName() : getStartControlClassName()}
        href={href}
        rel="nofollow"
      >
        {t("Build my plan")}
      </Link>
    </>
  );
}
