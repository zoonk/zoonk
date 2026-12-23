import { getCurrentSchool, hasSettings } from "@/lib/current-school";
import { getSignedInPerson } from "@/lib/signed-in-person";
import {
  PlaceBarAccountSkeleton,
  PlaceSideAccountSkeleton,
} from "@zoonk/learn/shell/place-account";
import { Suspense } from "react";
import { AccountMenu } from "./account-menu";

async function Account({ at }: { at: "bar" | "side" }) {
  const [person, current] = await Promise.all([getSignedInPerson(), getCurrentSchool()]);
  const isInMenu = at === "bar" && hasSettings(current?.areas);
  return person && <AccountMenu at={at} hasSettings={isInMenu} person={person} />;
}

export function SchoolSideAccount() {
  return (
    <Suspense fallback={<PlaceSideAccountSkeleton />}>
      <Account at="side" />
    </Suspense>
  );
}

export function SchoolBarAccount() {
  return (
    <Suspense fallback={<PlaceBarAccountSkeleton />}>
      <Account at="bar" />
    </Suspense>
  );
}
