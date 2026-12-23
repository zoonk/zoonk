import { getCompanyPath } from "@/lib/company-paths";
import { getMyCompanies } from "@zoonk/core/teams/company/my-companies";
import { MAIN_URL } from "@zoonk/utils/url";
import { notFound } from "next/navigation";
import { CompanyProvider } from "./company-context";
import { RememberCompany } from "./remember-company";
import { SignInGate } from "./sign-in-gate";

/**
 * Around every page of a company, full-screen tasks included: whoever works there gets it, and anybody else the
 * answer of a company that doesn't exist. Each page's own read checks again.
 */
export async function CompanyGate({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ company: string }>;
}) {
  const [{ company: address }, mine] = await Promise.all([params, getMyCompanies()]);

  if (!mine) {
    return <SignInGate next={getCompanyPath(address)} />;
  }

  const current = mine.companies.find((company) => company.address === address);

  if (!current) {
    notFound();
  }

  const ownZoonkUrl = new URL("/login?next=%2Ftoday", MAIN_URL).toString();

  return (
    <CompanyProvider value={{ ...mine, current, ownZoonkUrl }}>
      {children}
      <RememberCompany address={address} />
    </CompanyProvider>
  );
}
