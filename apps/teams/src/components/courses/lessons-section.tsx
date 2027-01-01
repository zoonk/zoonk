import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useExtracted } from "next-intl";

/** A course's lessons under their title, whoever looks at them. */
export function LessonsSection({ children }: { children: React.ReactNode }) {
  const t = useExtracted();

  return (
    <PageSection>
      <PageSectionTitle>
        {t({ description: "Title of a page with the lessons of a course.", message: "Lessons" })}
      </PageSectionTitle>
      {children}
    </PageSection>
  );
}
