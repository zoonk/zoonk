import { PendingTitle, PlaceRootPage } from "@zoonk/learn/shell/place-page";
import { RowsSkeleton } from "@zoonk/learner-web/components/rows-skeleton";
import { DashboardBarAccount } from "./dashboard-account";
import { DashboardCompany } from "./dashboard-company";

export function DashboardRootPage(
  props: Omit<React.ComponentProps<typeof PlaceRootPage>, "account" | "identity">,
) {
  return (
    <PlaceRootPage account={<DashboardBarAccount />} identity={<DashboardCompany />} {...props} />
  );
}

/** The room of a page not known yet, under the bar its frame already has. */
export function PageRoom() {
  return (
    <DashboardRootPage title={<PendingTitle />}>
      <RowsSkeleton />
    </DashboardRootPage>
  );
}
