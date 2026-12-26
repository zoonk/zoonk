"use client";

import {
  PlaceSideLink,
  PlaceSideNavigation,
  PlaceTabBar,
} from "@zoonk/learn/shell/place-navigation";
import { WithPathname } from "@zoonk/learner-web/frame/with-pathname";
import { SIDEBAR_ITEM_CLASS } from "@zoonk/ui/components/sidebar";
import { SidebarTooltip } from "@zoonk/ui/components/sidebar-toggle";
import { useExtracted } from "next-intl";
import { useDashboardPages, useSettingsPage, useYourPage } from "./dashboard-pages";

export function DashboardSideNavigation() {
  const t = useExtracted();
  const pages = useDashboardPages();

  return (
    <WithPathname>
      {(pathname) => (
        <PlaceSideNavigation label={t("Dashboard")} pathname={pathname} places={pages} />
      )}
    </WithPathname>
  );
}

export function DashboardSideFooter() {
  const settings = useSettingsPage();
  const { href, icon: Icon, label } = useYourPage();

  return (
    <>
      <WithPathname>
        {(pathname) => <PlaceSideLink pathname={pathname} place={settings} />}
      </WithPathname>
      <SidebarTooltip label={label}>
        <a className={SIDEBAR_ITEM_CLASS} href={href} rel="noreferrer" target="_blank">
          <Icon aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate">{label}</span>
        </a>
      </SidebarTooltip>
    </>
  );
}

export function DashboardTabBar() {
  const t = useExtracted();
  const pages = [...useDashboardPages(), useSettingsPage()];
  const yourPage = useYourPage();

  return (
    <WithPathname>
      {(pathname) => (
        <PlaceTabBar label={t("Dashboard")} links={[yourPage]} pathname={pathname} places={pages} />
      )}
    </WithPathname>
  );
}
