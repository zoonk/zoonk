import { PlaceRootPage } from "@zoonk/learn/shell/place-page";
import { CompanyBarAccount } from "./company-account";
import { CompanyIdentity } from "./company-identity";

export function CompanyRootPage(
  props: Omit<React.ComponentProps<typeof PlaceRootPage>, "account" | "identity">,
) {
  return (
    <PlaceRootPage account={<CompanyBarAccount />} identity={<CompanyIdentity />} {...props} />
  );
}
