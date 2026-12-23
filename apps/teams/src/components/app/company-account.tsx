"use client";

import {
  PlaceBarAccount,
  PlaceBarAccountSkeleton,
  PlaceSideAccount,
  PlaceSideAccountSkeleton,
} from "@zoonk/learn/shell/place-account";
import { logout } from "@zoonk/learner-web/lib/logout";
import { useCompany } from "./company-context";

/** They go by the name they have at this company; the address and the photo are their account's, for them alone. */
function useMe() {
  const open = useCompany();
  return open && { ...open.account, name: open.current.personName };
}

export function CompanySideAccount() {
  const me = useMe();

  return me ? (
    <PlaceSideAccount onLogout={() => void logout()} person={me} />
  ) : (
    <PlaceSideAccountSkeleton />
  );
}

export function CompanyBarAccount() {
  const me = useMe();

  return me ? (
    <PlaceBarAccount onLogout={() => void logout()} person={me} />
  ) : (
    <PlaceBarAccountSkeleton />
  );
}
