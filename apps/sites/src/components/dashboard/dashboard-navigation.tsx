"use client";

import { ACADEMY_PATH } from "@zoonk/core/brands/sites/dashboard-paths";
import { LearnLink } from "@zoonk/learn/learn-link";
import {
  PENDING_NAVIGATION_CLASS,
  TAB_BAR_ITEM_CLASS,
  TabBar,
  TabBarIcon,
  TabBarSlot,
  TabBarTitle,
} from "@zoonk/learn/shell/tab-bar";
import { usePathname } from "@zoonk/learner-web/i18n/navigation";
import { SIDEBAR_ITEM_CLASS } from "@zoonk/ui/components/sidebar";
import { SidebarTooltip } from "@zoonk/ui/components/sidebar-toggle";
import { ExternalLinkIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Suspense } from "react";
import {
  type DashboardPage,
  isCurrentPage,
  useDashboardPages,
  useSettingsPage,
  useYourPageLabel,
} from "./dashboard-pages";
import { MoreTab } from "./more-tab";

/** An address with an id in it is known only once its page is open, so nothing is marked until then. */
function WithPathname({ children }: { children: (pathname: string | null) => React.ReactNode }) {
  return (
    <Suspense fallback={children(null)}>
      <CurrentPathname>{children}</CurrentPathname>
    </Suspense>
  );
}

function CurrentPathname({ children }: { children: (pathname: string) => React.ReactNode }) {
  return children(usePathname());
}

function SideLink({ page, pathname }: { page: DashboardPage; pathname: string | null }) {
  const { href, icon: Icon, label } = page;
  const current = pathname !== null && isCurrentPage(pathname, href);

  return (
    <SidebarTooltip label={label}>
      <LearnLink
        aria-current={current ? "page" : undefined}
        className={SIDEBAR_ITEM_CLASS}
        href={href}
      >
        <Icon aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate">{label}</span>
      </LearnLink>
    </SidebarTooltip>
  );
}

export function DashboardSideNavigation() {
  const t = useExtracted();
  const pages = useDashboardPages();

  return (
    <nav aria-label={t("Dashboard")} className={PENDING_NAVIGATION_CLASS}>
      <WithPathname>
        {(pathname) => (
          <ul className="flex flex-col gap-0.5">
            {pages.map((page) => (
              <li key={page.href}>
                <SideLink page={page} pathname={pathname} />
              </li>
            ))}
          </ul>
        )}
      </WithPathname>
    </nav>
  );
}

export function DashboardSideFooter() {
  const settings = useSettingsPage();
  const yourPage = useYourPageLabel();

  return (
    <>
      <WithPathname>{(pathname) => <SideLink page={settings} pathname={pathname} />}</WithPathname>
      <SidebarTooltip label={yourPage}>
        <a className={SIDEBAR_ITEM_CLASS} href={ACADEMY_PATH} rel="noreferrer" target="_blank">
          <ExternalLinkIcon aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate">{yourPage}</span>
        </a>
      </SidebarTooltip>
    </>
  );
}

function BottomTab({ page, pathname }: { page: DashboardPage; pathname: string | null }) {
  const { href, icon: Icon, label } = page;
  const current = pathname !== null && isCurrentPage(pathname, href);

  return (
    <LearnLink
      aria-current={current ? "page" : undefined}
      className={TAB_BAR_ITEM_CLASS}
      href={href}
    >
      <TabBarIcon>
        <Icon aria-hidden="true" className="size-5" />
      </TabBarIcon>
      <TabBarTitle>{label}</TabBarTitle>
    </LearnLink>
  );
}

export function DashboardTabBar() {
  const t = useExtracted();
  const pages = useDashboardPages();
  const settings = useSettingsPage();
  const behindMore = [...pages.filter((page) => !page.tab), settings];

  return (
    <TabBar aria-label={t("Dashboard")}>
      <WithPathname>
        {(pathname) => (
          <>
            {pages
              .filter((page) => page.tab)
              .map((page) => (
                <TabBarSlot key={page.href}>
                  <BottomTab page={page} pathname={pathname} />
                </TabBarSlot>
              ))}
            <TabBarSlot>
              <MoreTab pages={behindMore} pathname={pathname} />
            </TabBarSlot>
          </>
        )}
      </WithPathname>
    </TabBar>
  );
}
