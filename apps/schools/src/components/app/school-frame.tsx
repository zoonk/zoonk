import { PlaceFrame } from "@zoonk/learn/shell/place-frame";
import { SchoolSideAccount } from "./school-account";
import { SchoolIdentity } from "./school-identity";
import { SchoolSideNavigation, SchoolTabBar } from "./school-navigation";

export function SchoolFrame({ children }: { children: React.ReactNode }) {
  return (
    <PlaceFrame
      account={<SchoolSideAccount />}
      identity={<SchoolIdentity />}
      navigation={<SchoolSideNavigation />}
      tabs={<SchoolTabBar />}
    >
      {children}
    </PlaceFrame>
  );
}
