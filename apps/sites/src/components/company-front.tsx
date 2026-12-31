import { CompanyLessons } from "@zoonk/learner-web/company/company-lessons";
import { CompanyLinks } from "@zoonk/learner-web/profile/profile-facts";
import { CompanyPageTitle } from "@zoonk/ui/patterns/company-page/company-page";

/** A company's page under its bar: what it offers in one line, then its lessons, its product leading. */
export function CompanyFront({
  links,
  title,
  ...page
}: React.ComponentProps<typeof CompanyLessons> & {
  links: readonly string[];
  /** Its line, or its name until there is one. */
  title: string;
}) {
  return (
    <>
      <CompanyPageTitle end={<CompanyLinks className="shrink-0 max-lg:hidden" links={links} />}>
        {title}
      </CompanyPageTitle>
      <CompanyLessons {...page} />
      {/* A phone's first screen belongs to the product, so where else the company is comes last. */}
      <CompanyLinks className="pt-10 lg:hidden" links={links} />
    </>
  );
}
