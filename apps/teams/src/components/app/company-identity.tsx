"use client";

import { ANOTHER_COMPANY_PATH, getCompanyPath } from "@/lib/company-paths";
import { type MyCompany } from "@zoonk/core/teams/company/my-companies";
import { LearnLink } from "@zoonk/learn/learn-link";
import { PlaceIdentitySkeleton } from "@zoonk/learn/shell/place-identity";
import { PlaceSwitcher } from "@zoonk/learn/shell/place-switcher";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { DropdownMenuItem, DropdownMenuSeparator } from "@zoonk/ui/components/dropdown-menu";
import { CheckIcon, PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { AfterPage, useCompany } from "./company-context";
import { useRoleName } from "./use-role-name";

function CompanyItem({ company, current }: { company: MyCompany; current: boolean }) {
  const roleName = useRoleName();
  const { address, color, logo, name } = company;

  return (
    <DropdownMenuItem
      aria-current={current ? "true" : undefined}
      render={<LearnLink href={getCompanyPath(address)} />}
    >
      <CompanyMark className="size-8" color={color} logo={logo} name={name} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate">{name}</span>
        <span className="text-muted-foreground text-xs">{roleName(company)}</span>
      </span>
      {current && <CheckIcon aria-hidden="true" />}
    </DropdownMenuItem>
  );
}

function Identity({ className }: { className?: string }) {
  const t = useExtracted();
  const open = useCompany();

  if (!open) {
    return null;
  }

  const { companies, current } = open;
  const { address, color, logo, name } = current;

  return (
    <PlaceSwitcher
      className={className}
      key={address}
      label={t({ description: "What pressing a company's name does.", message: "Switch company" })}
      mark={<CompanyMark className="size-7" color={color} logo={logo} name={name} />}
      name={name}
    >
      {companies.map((company) => (
        <CompanyItem
          company={company}
          current={company.address === address}
          key={company.address}
        />
      ))}
      <DropdownMenuSeparator />
      <DropdownMenuItem render={<LearnLink href={ANOTHER_COMPANY_PATH} />}>
        <span className="flex size-8 shrink-0 items-center justify-center">
          <PlusIcon aria-hidden="true" className="text-muted-foreground" />
        </span>
        {t("Add a company")}
      </DropdownMenuItem>
    </PlaceSwitcher>
  );
}

export function CompanyIdentity({ className }: { className?: string }) {
  return (
    <AfterPage fallback={<PlaceIdentitySkeleton />}>
      <Identity className={className} />
    </AfterPage>
  );
}
