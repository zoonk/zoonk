import { CompanyHome } from "@/components/company-home";
import { openPlan } from "@/lib/open-plan";
import { getCompanySite } from "@/lib/site";

/**
 * Every course, over the home and each of its topics, which only say which topic is open: going
 * between them loads nothing.
 */
export default async function CoursesLayout({ children }: LayoutProps<"/[host]/[lang]">) {
  await openPlan();

  return (
    <>
      <CompanyHome site={await getCompanySite()} />
      {children}
    </>
  );
}
