"use client";

import { type BrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { logout } from "@zoonk/learner-web/lib/logout";
import { BusyIcon } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { SIDEBAR_ACCOUNT_CLASS } from "@zoonk/ui/components/sidebar";
import { SidebarTooltip } from "@zoonk/ui/components/sidebar-toggle";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { DocumentLink } from "@zoonk/ui/patterns/links/pending-link";
import { Building2Icon, LogOutIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useDashboard } from "./dashboard-context";

type Person = BrandDashboard["person"];
type MenuProps = { companiesUrl: string; person: Person };

function AccountMenu({
  align,
  companiesUrl,
  person,
  side,
}: {
  align: "end" | "start";
  companiesUrl: string;
  person: Person;
  side: "bottom" | "top";
}) {
  const t = useExtracted();

  return (
    <DropdownMenuContent align={align} className="w-64" side={side}>
      <div className="flex items-center gap-2.5 px-3 py-2">
        <PersonAvatar person={person} size="default" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-medium">{person.name}</span>
          {person.email !== person.name && (
            <span className="text-muted-foreground text-xs wrap-anywhere">{person.email}</span>
          )}
        </span>
      </div>
      <DropdownMenuSeparator />
      <DropdownMenuItem closeOnClick={false} render={<DocumentLink href={companiesUrl} />}>
        <BusyIcon>
          <Building2Icon aria-hidden="true" />
        </BusyIcon>
        {t("Your companies")}
      </DropdownMenuItem>
      <DropdownMenuItem onClick={() => void logout()}>
        <LogOutIcon aria-hidden="true" />
        {t("Log out")}
      </DropdownMenuItem>
    </DropdownMenuContent>
  );
}

function SideAccountMenu({ companiesUrl, person }: MenuProps) {
  return (
    <DropdownMenu>
      <SidebarTooltip label={person.name}>
        <DropdownMenuTrigger className={SIDEBAR_ACCOUNT_CLASS}>
          <PersonAvatar person={person} />
          <span className="min-w-0 flex-1 truncate">{person.name}</span>
        </DropdownMenuTrigger>
      </SidebarTooltip>
      <AccountMenu align="start" companiesUrl={companiesUrl} person={person} side="top" />
    </DropdownMenu>
  );
}

export function DashboardSideAccount() {
  const dashboard = useDashboard();

  return dashboard ? (
    <SideAccountMenu companiesUrl={dashboard.companiesUrl} person={dashboard.person} />
  ) : (
    <div aria-hidden="true" className="flex h-11 items-center gap-1.5 px-1">
      <Skeleton className="size-6 shrink-0 rounded-full" />
      <Skeleton className="sidebar-collapsed:hidden h-3 w-24 rounded-sm" />
    </div>
  );
}

function BarAccountMenu({ companiesUrl, person }: MenuProps) {
  const t = useExtracted();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="focus-visible:ring-ring/50 hit-area relative rounded-full outline-none focus-visible:ring-[3px]">
        <PersonAvatar person={person} size="default" />
        <span className="sr-only">{t("{name}, account", { name: person.name })}</span>
      </DropdownMenuTrigger>
      <AccountMenu align="end" companiesUrl={companiesUrl} person={person} side="bottom" />
    </DropdownMenu>
  );
}

export function DashboardBarAccount() {
  const dashboard = useDashboard();

  return dashboard ? (
    <BarAccountMenu companiesUrl={dashboard.companiesUrl} person={dashboard.person} />
  ) : (
    <Skeleton aria-hidden="true" className="size-8 rounded-full" />
  );
}
