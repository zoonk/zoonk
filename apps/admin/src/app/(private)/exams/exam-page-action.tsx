import { CopyLinkButton } from "@/components/copy-link-button";
import { getCoursePageUrl } from "@/lib/course-page-url";
import { type Course, type Exam } from "@zoonk/db";
import { getContentLocale } from "@zoonk/utils/locale";
import { MakePageButton } from "../page-requests/new-page-button";

type PagedExam = Pick<Exam, "country" | "language" | "name" | "ownerId"> & {
  pages: Pick<Course, "isPublished" | "language" | "slug">[];
};

/**
 * An exam's one page, or making it. With a page in more than one language the button couldn't say
 * which it copies, so the exam's own page lists them. A learner's private exam never gets one.
 */
export function ExamPageAction({ exam, size }: { exam: PagedExam; size?: "bar" | "sm" }) {
  const { country, language, name } = exam;
  const pages = exam.pages.filter((page) => page.isPublished);
  const [page] = pages;

  if (exam.ownerId || pages.length > 1) {
    return null;
  }

  return page ? (
    <CopyLinkButton link={getCoursePageUrl(page)} name={name} size={size} />
  ) : (
    <MakePageButton
      draft={{ country, language: getContentLocale(language) ?? "en", name }}
      kind="exam"
      size={size}
    />
  );
}
