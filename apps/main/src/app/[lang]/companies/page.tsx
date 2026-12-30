import "@/app/utilities.css";
import { AccountContent, AccountFrame } from "@/components/account/account-frame";
import { getMyCompanies } from "@zoonk/core/brands/sites/companies";
import { BusyIcon } from "@zoonk/ui/components/button";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { DecisionHeading } from "@zoonk/ui/components/decision-heading";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { DocumentLink } from "@zoonk/ui/patterns/links/pending-link";
import { ChevronRightIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";

export const metadata = { robots: { follow: false, index: false } };

function dashboard(hostname: string) {
  return `https://${hostname}/dashboard` as const;
}

function CompanyLink({
  color,
  company,
  hostname,
  logo,
}: {
  color: string | null;
  company: string;
  hostname: string;
  logo: string | null;
}) {
  return (
    <DocumentLink
      className="hover:bg-muted flex items-center gap-3 rounded-2xl border p-4 text-sm font-medium wrap-anywhere"
      href={dashboard(hostname)}
    >
      <CompanyMark className="size-8" color={color} logo={logo} name={company} />
      {company}
      <BusyIcon className="text-muted-foreground ms-auto size-4 shrink-0">
        <ChevronRightIcon aria-hidden="true" className="size-4" />
      </BusyIcon>
    </DocumentLink>
  );
}

async function Companies() {
  const [account, t] = await Promise.all([getMyCompanies(), getExtracted()]);

  if (!account) {
    redirect("/login?next=/companies");
  }

  const { companies, name } = account;
  const [first, second] = companies;

  if (!first) {
    redirect("https://brands.zoonk.com");
  }

  if (!second) {
    redirect(dashboard(first.hostname));
  }

  return (
    <AccountFrame person={{ name }}>
      <AccountContent>
        <DecisionHeading title={t("Which company?")} />
        <ul className="flex flex-col gap-2">
          {companies.map(({ color, hostname, id, logo, name: company }) => (
            <li key={id}>
              <CompanyLink color={color} company={company} hostname={hostname} logo={logo} />
            </li>
          ))}
        </ul>
      </AccountContent>
    </AccountFrame>
  );
}

/** Someone with one company goes straight on, so it asks nothing yet. */
function CompaniesRoom() {
  return (
    <AccountFrame person={null}>
      <AccountContent>
        <Skeleton className="h-8 w-48 rounded-md" />
        <Skeleton className="h-16 rounded-2xl" />
      </AccountContent>
    </AccountFrame>
  );
}

export default function CompanyPage() {
  return (
    <Suspense fallback={<CompaniesRoom />}>
      <Companies />
    </Suspense>
  );
}
