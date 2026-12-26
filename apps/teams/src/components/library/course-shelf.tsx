import { type WritingCost } from "@/components/courses/writing-price";
import { useShelfKinds } from "@/components/shelves";
import { getCompanyPath } from "@/lib/company-paths";
import { LIBRARY_PATH } from "@/lib/library-paths";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PageSectionLink } from "@zoonk/learn/_components/page-section-link";
import { useExtracted } from "next-intl";
import { CourseIdeas } from "./course-ideas";
import { LanguageTile } from "./shelf-link";
import { SHELF_GRID_CLASS } from "./shelf-tile";

const FIRST_IDEAS = 4;

export function CourseShelf({ company, cost }: { company: string; cost: WritingCost | null }) {
  const t = useExtracted();
  const { languages } = useShelfKinds();

  return (
    <>
      <PageSection>
        <PageSectionHeader>
          <PageSectionTitle>
            {t({
              description:
                "Title over some of Zoonk's courses, on the page of a company's courses.",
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
          {languages.map((language) => (
            <LanguageTile company={company} key={language.language} language={language} />
          ))}
        </div>
      </PageSection>
      {cost && <CourseIdeas company={company} cost={cost} most={FIRST_IDEAS} />}
    </>
  );
}
