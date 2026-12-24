import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getCompanyTermsUrl } from "@zoonk/utils/url";

function CompanyTermsLink({ children }: { children: React.ReactNode }) {
  return (
    <a
      className="soft-link"
      href={getCompanyTermsUrl(useAppLocale())}
      rel="noopener"
      target="_blank"
    >
      {children}
    </a>
  );
}

/** `<terms>` in a sentence: what a company agrees to, opened beside the page it's reading. */
export function linkCompanyTerms(chunks: React.ReactNode) {
  return <CompanyTermsLink>{chunks}</CompanyTermsLink>;
}
