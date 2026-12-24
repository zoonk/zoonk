"use client";

import { NEW_COMPANY_PATH, getCompanyPath } from "@/lib/company-paths";
import { type MyCompany } from "@zoonk/core/teams/company/my-companies";
import { LearnLink } from "@zoonk/learn/learn-link";
import { PlaceIdentitySkeleton } from "@zoonk/learn/shell/place-identity";
import { PlaceSwitcher } from "@zoonk/learn/shell/place-switcher";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { DropdownMenuItem, DropdownMenuSeparator } from "@zoonk/ui/components/dropdown-menu";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { CheckIcon, PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { AfterPage, useCompany } from "./company-context";
import { useRoleName } from "./use-role-name";

function PlaceItem({
  current = false,
  line,
  mark,
  name,
  render,
}: {
  current?: boolean;
  line: string;
  mark: React.ReactNode;
  name: string;
  render: React.ReactElement;
}) {
  return (
    <DropdownMenuItem aria-current={current ? "true" : undefined} render={render}>
      {mark}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate">{name}</span>
        <span className="text-muted-foreground text-xs">{line}</span>
      </span>
      {current && <CheckIcon aria-hidden="true" />}
    </DropdownMenuItem>
  );
}

function CompanyItem({ company, current }: { company: MyCompany; current: boolean }) {
  const roleName = useRoleName();
  const { address, color, logo, name } = company;

  return (
    <PlaceItem
      current={current}
      line={roleName(company)}
      mark={<CompanyMark className="size-8" color={color} logo={logo} name={name} />}
      name={name}
      render={<LearnLink href={getCompanyPath(address)} />}
    />
  );
}

function Identity({ className }: { className?: string }) {
  const t = useExtracted();
  const open = useCompany();

  if (!open) {
    return null;
  }

  const { account, companies, current, ownZoonkUrl } = open;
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
      <PlaceItem
        line={t({
          description: "Under something at work that no company sees.",
          message: "Only you see it",
        })}
        mark={<PersonAvatar person={account} size="default" />}
        name={t({
          description:
            "Row that opens somebody's private learning on zoonk.com, apart from their company's.",
          message: "Learn anything you want",
        })}
        render={<a href={ownZoonkUrl} />}
      />
      <DropdownMenuSeparator />
      <DropdownMenuItem render={<LearnLink href={NEW_COMPANY_PATH} />}>
        <span className="flex size-8 shrink-0 items-center justify-center">
          <PlusIcon aria-hidden="true" className="text-muted-foreground" />
        </span>
        {t("Add a company")}
      </DropdownMenuItem>
    </PlaceSwitcher>
  );
}

/** Whose space this is. Its menu has every company they're in, and their own Zoonk apart from all of them. */
export function CompanyIdentity({ className }: { className?: string }) {
  return (
    <AfterPage fallback={<PlaceIdentitySkeleton />}>
      <Identity className={className} />
    </AfterPage>
  );
}
