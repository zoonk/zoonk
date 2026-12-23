import {
  LearnShell,
  LearnShellContent,
  LearnShellMain,
  LearnSkipLink,
} from "@zoonk/learn/shell/learn-shell";
import {
  Sidebar,
  SidebarBody,
  SidebarFooter,
  SidebarHeader,
  SidebarHeaderRow,
} from "@zoonk/ui/components/sidebar";
import { SidebarToggle } from "@zoonk/ui/components/sidebar-toggle";
import { getExtracted } from "next-intl/server";
import { DashboardSideAccount } from "./dashboard-account";
import { DashboardCompany } from "./dashboard-company";
import {
  DashboardSideFooter,
  DashboardSideNavigation,
  DashboardTabBar,
} from "./dashboard-navigation";

/** The team's frame: the same sidebar, bars and tabs as the learner's app, with the company's pages. */
export async function DashboardFrame({ children }: { children: React.ReactNode }) {
  const t = await getExtracted();

  return (
    <LearnShell className="overflow-x-clip">
      <LearnSkipLink>{t("Skip to content")}</LearnSkipLink>
      <Sidebar aria-label={t("Sidebar")} className="gap-4">
        <SidebarHeader className="gap-4">
          <SidebarHeaderRow className="min-h-11">
            <DashboardCompany />
            <SidebarToggle
              collapseLabel={t("Collapse sidebar")}
              expandLabel={t("Expand sidebar")}
            />
          </SidebarHeaderRow>
        </SidebarHeader>
        <SidebarBody className="gap-4">
          <DashboardSideNavigation />
        </SidebarBody>
        <SidebarFooter>
          <DashboardSideFooter />
          <DashboardSideAccount />
        </SidebarFooter>
      </Sidebar>

      <LearnShellContent>
        <LearnShellMain>{children}</LearnShellMain>
        <DashboardTabBar />
      </LearnShellContent>
    </LearnShell>
  );
}
