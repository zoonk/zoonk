import { PlaceFrame } from "@zoonk/learn/shell/place-frame";
import { DashboardSideAccount } from "./dashboard-account";
import { DashboardCompany } from "./dashboard-company";
import {
  DashboardSideFooter,
  DashboardSideNavigation,
  DashboardTabBar,
} from "./dashboard-navigation";

export function DashboardFrame({
  bar,
  children,
}: {
  /** Over every page, such as while the academy isn't live yet. */
  bar?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <PlaceFrame
      account={<DashboardSideAccount />}
      bar={bar}
      foot={<DashboardSideFooter />}
      identity={<DashboardCompany />}
      navigation={<DashboardSideNavigation />}
      tabs={<DashboardTabBar />}
    >
      {children}
    </PlaceFrame>
  );
}
