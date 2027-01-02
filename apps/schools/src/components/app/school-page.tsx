import { getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { PlaceBarAccountSkeleton } from "@zoonk/learn/shell/place-account";
import { PlaceIdentitySkeleton } from "@zoonk/learn/shell/place-identity";
import { PlaceChildPage, PlaceRootPage } from "@zoonk/learn/shell/place-page";
import { Suspense } from "react";
import { OwnHand } from "../safety/own-hand";
import { BarSearch } from "./find-anything";
import { SchoolBarAccount } from "./school-account";
import { SchoolIdentity } from "./school-identity";

/** Under `lg` the bar starts with the school and ends with whoever is here, but for a student. */
async function BarStart() {
  const mine = await getMySchools();

  // They know what school they're in, so their own face is there, and the hand has the other corner.
  return mine?.kind === "student" ? (
    <span className="flex ps-1">
      <SchoolBarAccount />
    </span>
  ) : (
    <SchoolIdentity />
  );
}

async function BarEnd({ action, hasField }: { action: React.ReactNode; hasField: boolean }) {
  const mine = await getMySchools();

  return (
    <>
      {action}
      {!hasField && <BarSearch />}
      {mine?.kind === "student" ? <OwnHand /> : <SchoolBarAccount />}
    </>
  );
}

/** One of the pages the sidebar lists; `PlaceChildPage` draws one opened from it. */
export function SchoolRootPage({
  action,
  barAction,
  hasField = false,
  ...props
}: Omit<React.ComponentProps<typeof PlaceRootPage>, "account" | "identity"> & {
  /** On a phone, beside the glass. */
  barAction?: React.ReactNode;
  /** The page has the search's own field on a phone, so its bar has no glass. */
  hasField?: boolean;
}) {
  return (
    <PlaceRootPage
      account={
        <Suspense fallback={<PlaceBarAccountSkeleton />}>
          <BarEnd action={barAction} hasField={hasField} />
        </Suspense>
      }
      action={
        <span className="flex items-center gap-2">
          {action}
          <span className="hidden lg:block">
            <OwnHand />
          </span>
        </span>
      }
      identity={
        <Suspense fallback={<PlaceIdentitySkeleton />}>
          <BarStart />
        </Suspense>
      }
      {...props}
    />
  );
}

/** A page a student opened from one of those. The hand stays in its corner. */
export function StudentChildPage(
  props: Omit<React.ComponentProps<typeof PlaceChildPage>, "actions">,
) {
  return <PlaceChildPage actions={<OwnHand />} {...props} />;
}
