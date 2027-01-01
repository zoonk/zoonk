import { getCompanyPath } from "@/lib/company-paths";
import { LIBRARY_PATH } from "@/lib/library-paths";
import { DOCUMENTS_PATH } from "@/lib/training-paths";
import { PageTab, PageTabs } from "@zoonk/learn/_components/page-tabs";
import { useExtracted } from "next-intl";

export type ShelfTab = "documents" | "library" | "yours";

/** More than somebody sees at a glance, so their number is worth a place on the tab. */
const MANY = 20;

/** `yours` is how many the company has. Before the first there's no tab for them, and Zoonk's stand in their place. */
export function ShelfTabs({
  company,
  current,
  yours,
}: {
  company: string;
  current: ShelfTab;
  yours: number;
}) {
  const t = useExtracted();

  return (
    <PageTabs label={t("Courses")}>
      {yours > 0 && (
        <PageTab
          count={yours > MANY ? yours : undefined}
          current={current === "yours"}
          href={getCompanyPath(company, "/courses")}
        >
          {t({
            description: "[your-courses] A tab: the courses a company has.",
            id: "yourCourses",
            message: "Yours",
          })}
        </PageTab>
      )}
      <PageTab
        current={current === "library" || (current === "yours" && yours === 0)}
        href={getCompanyPath(company, LIBRARY_PATH)}
      >
        {t({
          description: "Title over some of Zoonk's courses, on the page of a company's courses.",
          message: "From Zoonk",
        })}
      </PageTab>
      <PageTab current={current === "documents"} href={getCompanyPath(company, DOCUMENTS_PATH)}>
        {t("Documents")}
      </PageTab>
    </PageTabs>
  );
}
