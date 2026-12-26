import { PlaceRootPage } from "@zoonk/learn/shell/place-page";
import { SchoolBarAccount } from "./school-account";
import { SchoolIdentity } from "./school-identity";

/** One of the pages the sidebar lists; `PlaceChildPage` draws one opened from it. */
export function SchoolRootPage(
  props: Omit<React.ComponentProps<typeof PlaceRootPage>, "account" | "identity">,
) {
  return <PlaceRootPage account={<SchoolBarAccount />} identity={<SchoolIdentity />} {...props} />;
}
