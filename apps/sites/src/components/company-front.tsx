import { CompanyLessons } from "@zoonk/learner-web/company/company-lessons";
import { CompanyLinks } from "@zoonk/learner-web/profile/profile-facts";
import { CompanyPageTitle } from "@zoonk/ui/patterns/company-page/company-page";

export function CompanyFront({
  links,
  title,
  ...page
}: React.ComponentProps<typeof CompanyLessons> & { links: readonly string[]; title: string }) {
  return (
    <>
      <CompanyPageTitle>{title}</CompanyPageTitle>
      <CompanyLessons {...page} />
      {/* The first screen is for what the company teaches, so where else it is comes last. */}
      <CompanyLinks className="pt-10 lg:pt-14" links={links} />
    </>
  );
}
