import { Moved } from "@/components/app/moved";
import { getCompanyPath } from "@/lib/company-paths";

export default function MovedPage({ params }: PageProps<"/[lang]/c/[company]/courses/new">) {
  return <Moved params={params} to={({ company }) => getCompanyPath(company, "/courses")} />;
}
