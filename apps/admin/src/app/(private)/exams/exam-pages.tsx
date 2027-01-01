import { AdminSection } from "@/components/admin-section";
import { CopyLinkButton } from "@/components/copy-link-button";
import { DetailField, DetailFields } from "@/components/detail-field";
import { Link } from "@/components/link";
import { StateMark } from "@/components/state-mark";
import { type AdminExam } from "@/data/exams/get-exam";
import { getCoursePageUrl } from "@/lib/course-page-url";
import { languageName } from "@/lib/language-filter";
import { LINK_CLASS } from "@/lib/link-class";

/** An exam's page in each language, once there is one: the header copies the only one's link. */
export function ExamPages({ pages }: Pick<AdminExam, "pages">) {
  if (pages.length === 0) {
    return null;
  }

  return (
    <AdminSection title={pages.length > 1 ? "Pages" : "Page"}>
      <DetailFields>
        {pages.map((page) => (
          <DetailField key={page.id} label={languageName(page.language)} mono={false}>
            <span className="flex flex-wrap items-center justify-between gap-2">
              <Link className={LINK_CLASS} href={`/courses/${page.id}`}>
                {page.title}
              </Link>
              {page.isPublished ? (
                <CopyLinkButton link={getCoursePageUrl(page)} name={page.title} />
              ) : (
                <StateMark state="archived">Hidden</StateMark>
              )}
            </span>
          </DetailField>
        ))}
      </DetailFields>
    </AdminSection>
  );
}
