import { PlaceRootPage } from "@zoonk/learn/shell/place-page";
import { DashboardBarAccount } from "./dashboard-account";
import { DashboardCompany } from "./dashboard-company";

export function DashboardRootPage(
  props: Omit<React.ComponentProps<typeof PlaceRootPage>, "account" | "identity">,
) {
  return (
    <PlaceRootPage account={<DashboardBarAccount />} identity={<DashboardCompany />} {...props} />
  );
}
