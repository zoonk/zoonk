import { canOpenSettings } from "@/lib/can-open";
import { getCurrentSchool } from "@/lib/current-school";
import { getSignedInPerson } from "@/lib/signed-in-person";
import { getMe } from "@zoonk/core/schools/student/me";
import {
  PlaceBarAccountSkeleton,
  PlaceSideAccountSkeleton,
} from "@zoonk/learn/shell/place-account";
import { Suspense } from "react";
import { AccountMenu } from "./account-menu";
import { StudentMenu } from "./student-menu";

async function Account({ at }: { at: "bar" | "side" }) {
  const [person, current] = await Promise.all([getSignedInPerson(), getCurrentSchool()]);

  if (!person) {
    const me = await getMe();
    return me && <StudentMenu at={at} me={me} />;
  }

  const hasSettings = at === "bar" && current !== null && canOpenSettings(current.areas);
  return <AccountMenu at={at} hasSettings={hasSettings} person={person} />;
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
