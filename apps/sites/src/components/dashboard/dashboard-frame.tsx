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
}: Pick<React.ComponentProps<typeof PlaceFrame>, "bar" | "children">) {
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
