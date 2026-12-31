import { Moved } from "@/components/app/moved";
import { getCompanyPath } from "@/lib/company-paths";

export default function MovedPage({
  params,
}: PageProps<"/[lang]/c/[company]/courses/new/your-ai">) {
  return (
    <Moved params={params} to={({ company }) => getCompanyPath(company, "/settings/your-ai")} />
  );
}
