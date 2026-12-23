import { PlaceFrame } from "@zoonk/learn/shell/place-frame";
import { DashboardSideAccount } from "./dashboard-account";
import { DashboardCompany } from "./dashboard-company";
import {
  DashboardSideFooter,
  DashboardSideNavigation,
  DashboardTabBar,
} from "./dashboard-navigation";

export function DashboardFrame({ children }: { children: React.ReactNode }) {
  return (
    <PlaceFrame
      account={<DashboardSideAccount />}
      foot={<DashboardSideFooter />}
      identity={<DashboardCompany />}
      navigation={<DashboardSideNavigation />}
      tabs={<DashboardTabBar />}
    >
      {children}
    </PlaceFrame>
  );
}
