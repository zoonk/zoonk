"use client";

import { getCompanyPath } from "@/lib/company-paths";
import { LearnLink } from "@zoonk/learn/learn-link";
import {
  PlaceBarAccount,
  PlaceBarAccountSkeleton,
  PlaceSideAccount,
  PlaceSideAccountSkeleton,
} from "@zoonk/learn/shell/place-account";
import { logout } from "@zoonk/learner-web/lib/logout";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { EyeIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useCompany } from "./company-context";

/** They go by the name they have at this company; the address and the photo are their account's, for them alone. */
function useMe() {
  const open = useCompany();
  return open && { ...open.account, name: open.current.personName };
}

function WhatTheySeeItem() {
  const t = useExtracted();
  const open = useCompany();

  return (
    open && (
      <DropdownMenuItem
        render={<LearnLink href={getCompanyPath(open.current.address, "/what-they-see")} />}
      >
        <EyeIcon aria-hidden="true" />
        {t("What {company} sees", { company: open.current.name })}
      </DropdownMenuItem>
    )
  );
}

export function CompanySideAccount() {
  const me = useMe();

  return me ? (
    <PlaceSideAccount onLogout={() => void logout()} person={me}>
      <WhatTheySeeItem />
    </PlaceSideAccount>
  ) : (
    <PlaceSideAccountSkeleton />
  );
}

export function CompanyBarAccount() {
  const me = useMe();

  return me ? (
    <PlaceBarAccount onLogout={() => void logout()} person={me}>
      <WhatTheySeeItem />
    </PlaceBarAccount>
  ) : (
    <PlaceBarAccountSkeleton />
  );
}
