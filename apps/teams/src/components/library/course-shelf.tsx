import { useFirstShelf } from "@/components/shelves";
import { getCompanyPath } from "@/lib/company-paths";
import { LIBRARY_PATH } from "@/lib/library-paths";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PageSectionLink } from "@zoonk/learn/_components/page-section-link";
import { useExtracted } from "next-intl";
import { ShelfLink } from "./shelf-link";
import { SHELF_GRID_CLASS } from "./shelf-tile";

export function CourseShelf({ company }: { company: string }) {
  const t = useExtracted();
  const courses = useFirstShelf();

  return (
    <PageSection>
      <PageSectionHeader>
        <PageSectionTitle>
          {t({
            description: "Title over some of Zoonk's courses, on the page of a company's courses.",
            message: "From Zoonk",
          })}
        </PageSectionTitle>
        <PageSectionLink href={getCompanyPath(company, LIBRARY_PATH)}>
          {t({
            description: "[any-topic] Opens all of Zoonk's courses, beside a few of them.",
            message: "Any subject",
          })}
        </PageSectionLink>
      </PageSectionHeader>
      <div className={SHELF_GRID_CLASS}>
        {courses.map((course) => (
          <ShelfLink company={company} course={course} key={course.name} />
        ))}
      </div>
    </PageSection>
  );
}
