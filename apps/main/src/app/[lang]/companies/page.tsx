import "@/app/utilities.css";
import { getMyCompanies } from "@zoonk/core/brands/sites/companies";
import { Avatar, AvatarFallback, AvatarImage } from "@zoonk/ui/components/avatar";
import { ZoonkLogo } from "@zoonk/ui/components/zoonk-logo";
import { ChevronRightIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";

export const metadata = { robots: { follow: false, index: false } };

function dashboard(hostname: string) {
  return `https://${hostname}/dashboard` as const;
}

function CompanyLink({
  company,
  hostname,
  logo,
}: {
  company: string;
  hostname: string;
  logo: string | null;
}) {
  return (
    <a
      className="hover:bg-muted flex items-center gap-3 rounded-2xl border p-4 text-sm font-medium wrap-anywhere"
      href={dashboard(hostname)}
    >
      <Avatar className="rounded-lg after:rounded-lg">
        <AvatarImage alt="" className="rounded-lg" src={logo ?? undefined} />
        <AvatarFallback className="rounded-lg">{company[0]}</AvatarFallback>
      </Avatar>
      {company}
      <ChevronRightIcon aria-hidden className="text-muted-foreground ms-auto size-4 shrink-0" />
    </a>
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
    <div className="flex min-h-dvh flex-col p-5">
      <header className="flex items-center justify-between">
        <ZoonkLogo className="size-7" />
        <Avatar>
          <AvatarFallback>{name[0]}</AvatarFallback>
        </Avatar>
      </header>
      <main className="mx-auto my-auto flex w-full max-w-sm flex-col gap-7 py-10">
        <h1 className="text-title text-balance">{t("Which company?")}</h1>
        <ul className="flex flex-col gap-2">
          {companies.map(({ hostname, id, logo, name: company }) => (
            <li key={id}>
              <CompanyLink company={company} hostname={hostname} logo={logo} />
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
export default function CompanyPage() {
  return (
    <Suspense>
      <Companies />
    </Suspense>
  );
}
