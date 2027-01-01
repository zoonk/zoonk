import { PlaceRootPage } from "@zoonk/learn/shell/place-page";
import { CompanyBarAccount } from "./company-account";
import { CompanyIdentity } from "./company-identity";
import { CompanyBarSearch } from "./company-search";

export function CompanyRootPage(
  props: Omit<React.ComponentProps<typeof PlaceRootPage>, "account" | "identity" | "search">,
) {
  return (
    <PlaceRootPage
      account={<CompanyBarAccount />}
      identity={<CompanyIdentity />}
      search={<CompanyBarSearch />}
      {...props}
    />
  );
}
