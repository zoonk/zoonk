import { getCompanyPath } from "@/lib/company-paths";
import { LIBRARY_PATH } from "@/lib/library-paths";
import { DOCUMENTS_PATH } from "@/lib/training-paths";
import { PageTab, PageTabs } from "@zoonk/learn/_components/page-tabs";
import { useExtracted } from "next-intl";

export type ShelfTab = "documents" | "library" | "yours";

/** `yours` is how many there are, once that's more than somebody sees at a glance. */
export function ShelfTabs({
  company,
  current,
  yours,
}: {
  company: string;
  current: ShelfTab;
  yours?: number;
}) {
  const t = useExtracted();

  return (
    <PageTabs label={t("Courses")}>
      <PageTab
        count={yours}
        current={current === "yours"}
        href={getCompanyPath(company, "/courses")}
      >
        {t({
          description: "[your-courses] A tab: the courses a company has.",
          id: "yourCourses",
          message: "Yours",
        })}
      </PageTab>
      <PageTab current={current === "library"} href={getCompanyPath(company, LIBRARY_PATH)}>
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
