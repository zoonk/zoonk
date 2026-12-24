"use client";

import {
  PlaceBarAccount,
  PlaceBarAccountSkeleton,
  PlaceSideAccount,
  PlaceSideAccountSkeleton,
} from "@zoonk/learn/shell/place-account";
import { logout } from "@zoonk/learner-web/lib/logout";
import { BusyIcon } from "@zoonk/ui/components/button";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { DocumentLink } from "@zoonk/ui/patterns/links/pending-link";
import { Building2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useDashboard } from "./dashboard-context";

function YourCompanies({ href }: { href: string }) {
  const t = useExtracted();

  return (
    <DropdownMenuItem closeOnClick={false} render={<DocumentLink href={href} />}>
      <BusyIcon>
        <Building2Icon aria-hidden="true" />
      </BusyIcon>
      {t("Your companies")}
    </DropdownMenuItem>
  );
}

export function DashboardSideAccount() {
  const dashboard = useDashboard();

  return dashboard ? (
    <PlaceSideAccount onLogout={() => void logout()} person={dashboard.person}>
      <YourCompanies href={dashboard.companiesUrl} />
    </PlaceSideAccount>
  ) : (
    <PlaceSideAccountSkeleton />
  );
}

export function DashboardBarAccount() {
  const dashboard = useDashboard();

  return dashboard ? (
    <PlaceBarAccount onLogout={() => void logout()} person={dashboard.person}>
      <YourCompanies href={dashboard.companiesUrl} />
    </PlaceBarAccount>
  ) : (
    <PlaceBarAccountSkeleton />
  );
}
