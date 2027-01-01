import { canOpenSettings, canUseLibrary, runsSchool } from "@/lib/can-open";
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
  // A computer's menu has these beside the face.
  const onBar = at === "bar" ? current : null;
  const hasSettings = onBar !== null && canOpenSettings(onBar.areas);

  const hasLibrary =
    onBar !== null &&
    canUseLibrary(onBar.areas, onBar.school) &&
    runsSchool(onBar.areas, onBar.school);

  return (
    person && (
      <AccountMenu
        at={at}
        hasLessons={current?.school.hasLessons ?? false}
        hasLibrary={hasLibrary}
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
