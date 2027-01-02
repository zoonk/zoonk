import {
  Sidebar,
  SidebarBody,
  SidebarFooter,
  SidebarHeader,
  SidebarHeaderRow,
} from "@zoonk/ui/components/sidebar";
import { SidebarToggle } from "@zoonk/ui/components/sidebar-toggle";
import { useExtracted } from "next-intl";
import {
  LearnShell,
  LearnShellAround,
  LearnShellContent,
  LearnShellMain,
  LearnSkipLink,
} from "./learn-shell";

export function PlaceFrame({
  account,
  bar,
  children,
  foot,
  identity,
  navigation,
  search,
  tabs,
}: {
  account: React.ReactNode;
  /** Over every page, such as while a company's page isn't live yet. */
  bar?: React.ReactNode;
  children: React.ReactNode;
  foot?: React.ReactNode;
  identity: React.ReactNode;
  navigation: React.ReactNode;
  search?: React.ReactNode;
  tabs: React.ReactNode;
}) {
  const t = useExtracted();

  return (
    <LearnShell className="overflow-x-clip">
      <LearnShellAround>
        <LearnSkipLink>{t("Skip to content")}</LearnSkipLink>
        <Sidebar aria-label={t("Sidebar")} className="gap-4">
          <SidebarHeader className="gap-4">
            <SidebarHeaderRow className="min-h-11">
              {identity}
              <SidebarToggle
                collapseLabel={t("Collapse sidebar")}
                expandLabel={t("Expand sidebar")}
              />
            </SidebarHeaderRow>
            {search}
          </SidebarHeader>
          <SidebarBody className="gap-4">{navigation}</SidebarBody>
          <SidebarFooter>
            {foot}
            {account}
          </SidebarFooter>
        </Sidebar>
      </LearnShellAround>

      <LearnShellContent>
        {bar && <LearnShellAround>{bar}</LearnShellAround>}
        <LearnShellMain>{children}</LearnShellMain>
        <LearnShellAround>{tabs}</LearnShellAround>
      </LearnShellContent>
    </LearnShell>
  );
}
