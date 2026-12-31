import { PlaceRootPage } from "@zoonk/learn/shell/place-page";
import { BarSearch } from "./find-anything";
import { SchoolBarAccount } from "./school-account";
import { SchoolIdentity } from "./school-identity";

/** One of the pages the sidebar lists; `PlaceChildPage` draws one opened from it. */
export function SchoolRootPage({
  barAction,
  ...props
}: Omit<React.ComponentProps<typeof PlaceRootPage>, "account" | "identity"> & {
  /** On a phone, beside the glass. */
  barAction?: React.ReactNode;
}) {
  return (
    <PlaceRootPage
      account={
        <>
          {barAction}
          <BarSearch />
          <SchoolBarAccount />
        </>
      }
      identity={<SchoolIdentity />}
      {...props}
    />
  );
}
