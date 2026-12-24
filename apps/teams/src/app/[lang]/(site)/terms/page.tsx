import { TermsPage, getTermsMetadata } from "@/components/pages/terms/terms-page";

export const ensureStatic = "navigation";

export const generateMetadata = () => getTermsMetadata();

export default function Page() {
  return <TermsPage />;
}
