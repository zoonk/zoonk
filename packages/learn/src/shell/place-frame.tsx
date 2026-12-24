import {
  Sidebar,
  SidebarBody,
  SidebarFooter,
  SidebarHeader,
  SidebarHeaderRow,
} from "@zoonk/ui/components/sidebar";
import { SidebarToggle } from "@zoonk/ui/components/sidebar-toggle";
import { useExtracted } from "next-intl";
import { LearnShell, LearnShellContent, LearnShellMain, LearnSkipLink } from "./learn-shell";

/**
 * The learner's frame for an app whose people work in places: the same sidebar, bars and tabs, with
 * whose place it is (`identity`) at the top and the person at the foot.
 */
export function PlaceFrame({
  account,
  children,
  foot,
  identity,
  navigation,
  search,
  tabs,
}: {
  account: React.ReactNode;
  children: React.ReactNode;
  /** Links over the account. */
  foot?: React.ReactNode;
  identity: React.ReactNode;
  navigation: React.ReactNode;
  /** The box that finds something in this place. */
  search?: React.ReactNode;
  tabs: React.ReactNode;
}) {
  const t = useExtracted();

  return (
    <LearnShell className="overflow-x-clip">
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

      <LearnShellContent>
        <LearnShellMain>{children}</LearnShellMain>
        {tabs}
      </LearnShellContent>
    </LearnShell>
  );
}
