import { canOpenSettings } from "@/lib/can-open";
import { getCurrentSchool } from "@/lib/current-school";
import { getSignedInPerson } from "@/lib/signed-in-person";
import {
  PlaceBarAccountSkeleton,
  PlaceSideAccountSkeleton,
} from "@zoonk/learn/shell/place-account";
import { Suspense } from "react";
import { AccountMenu } from "./account-menu";

async function Account({ at }: { at: "bar" | "side" }) {
  const [person, current] = await Promise.all([getSignedInPerson(), getCurrentSchool()]);
  const hasSettings = at === "bar" && current !== null && canOpenSettings(current.areas);

  return (
    person && (
      <AccountMenu
        at={at}
        hasLessons={current?.school.hasLessons ?? false}
        hasSettings={hasSettings}
        kind={person.kind}
        person={person}
      />
    )
  );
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
