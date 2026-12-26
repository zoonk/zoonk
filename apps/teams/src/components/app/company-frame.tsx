import { PlaceFrame } from "@zoonk/learn/shell/place-frame";
import { CompanySideAccount } from "./company-account";
import { CompanyIdentity } from "./company-identity";
import { CompanySideFooter, CompanySideNavigation, CompanyTabBar } from "./company-navigation";
import { CompanySearch } from "./company-search";

export function CompanyFrame({ children }: { children: React.ReactNode }) {
  return (
    <PlaceFrame
      account={<CompanySideAccount />}
      foot={<CompanySideFooter />}
      identity={<CompanyIdentity className="flex-1" />}
      navigation={<CompanySideNavigation />}
      search={<CompanySearch />}
      tabs={<CompanyTabBar />}
    >
      {children}
    </PlaceFrame>
  );
}
