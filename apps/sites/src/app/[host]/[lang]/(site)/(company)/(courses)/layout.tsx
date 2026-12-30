import { CompanyHome } from "@/components/company-home";
import { getCompanySite } from "@/lib/site";

/**
 * Every course, over the home and each of its topics, which only say which topic is open: going
 * between them loads nothing.
 */
export default async function CoursesLayout({ children }: LayoutProps<"/[host]/[lang]">) {
  return (
    <>
      <CompanyHome site={await getCompanySite()} />
      {children}
    </>
  );
}
