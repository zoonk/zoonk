"use client";

import { Link } from "@/components/link";
import { type InboxQueueName } from "@/data/inbox/get-inbox";
import { SidePanel, SidePanelContent, SidePanelTitle } from "@zoonk/ui/components/side-panel";
import {
  SIDEBAR_ITEM_CLASS,
  Sidebar,
  SidebarBody,
  SidebarFooter,
  SidebarHeader,
  SidebarHeaderRow,
  SidebarSection,
} from "@zoonk/ui/components/sidebar";
import { SidebarSearch, SidebarToggle, SidebarTooltip } from "@zoonk/ui/components/sidebar-toggle";
import { openCommandPalette } from "@zoonk/ui/lib/command-palette-event";
import { cn } from "@zoonk/ui/lib/utils";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { adminNavigation } from "./admin-navigation";

function isActive(pathname: string, url: string) {
  if (url === "/") {
    return pathname === "/";
  }

  return pathname.startsWith(url);
}

/**
 * The navigation scrolls on its own when the window is shorter than it, so the current item is
 * brought into its view: staff always see which page they're on.
 */
function keepInView(item: HTMLElement | null) {
  const body = item?.closest<HTMLElement>("[data-slot=sidebar-body]");

  if (!item || !body) {
    return;
  }

  const itemBox = item.getBoundingClientRect();
  const bodyBox = body.getBoundingClientRect();

  if (itemBox.bottom > bodyBox.bottom) {
    body.scrollTop += itemBox.bottom - bodyBox.bottom + itemBox.height;
  } else if (itemBox.top < bodyBox.top) {
    body.scrollTop -= bodyBox.top - itemBox.top + itemBox.height;
  }
}

export type AdminNavCounts = Record<InboxQueueName, React.ReactNode>;

type AdminNavProps = { counts: AdminNavCounts; onNavigate?: () => void };

/** Null while the address streams in on a first load: the links paint at once, unmarked. */
function AdminNav({ counts, onNavigate, pathname }: AdminNavProps & { pathname: string | null }) {
  return adminNavigation.map((group) => (
    <SidebarSection
      aria-label={group.label ?? "Home"}
      className="snap-start lg:gap-0"
      key={group.label ?? "home"}
      label={group.label}
    >
      {group.items.map(({ icon: Icon, label, queue, url }) => {
        const count = queue ? counts[queue] : null;
        const current = pathname !== null && isActive(pathname, url);

        return (
          <SidebarTooltip
            key={label}
            label={
              <>
                {label}
                {count}
              </>
            }
          >
            <Link
              aria-current={current ? "page" : undefined}
              className={cn(
                SIDEBAR_ITEM_CLASS,
                "hit-area-nearest snap-start after:inset-0 lg:h-7.5 pointer-coarse:h-11",
              )}
              data-slot="sidebar-item"
              href={url}
              onNavigate={onNavigate}
              ref={current ? keepInView : undefined}
            >
              <Icon aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate">{label}</span>
              {count}
            </Link>
          </SidebarTooltip>
        );
      })}
    </SidebarSection>
  ));
}

function CurrentAdminNav(props: AdminNavProps) {
  return <AdminNav {...props} pathname={usePathname()} />;
}

/** The account slot streams in apart, so the frame around every page paints at once. */
type AdminSidebarProps = { account: React.ReactNode; counts: AdminNavCounts };

function AdminSidebarContent({
  account,
  counts,
  onNavigate,
}: AdminSidebarProps & { onNavigate?: () => void }) {
  return (
    <>
      {/* The items fit a 900 px laptop window; a shorter one scrolls by whole items. */}
      <SidebarBody className="snap-y snap-mandatory scroll-pt-3 gap-3 lg:gap-2">
        <Suspense fallback={<AdminNav counts={counts} onNavigate={onNavigate} pathname={null} />}>
          <CurrentAdminNav counts={counts} onNavigate={onNavigate} />
        </Suspense>
      </SidebarBody>

      {/* Its hairline keeps the account apart from the navigation that scrolls above it. */}
      <SidebarFooter className="border-t">{account}</SidebarFooter>
    </>
  );
}

export function AppSidebar({ account, counts }: AdminSidebarProps) {
  return (
    <Sidebar aria-label="Sidebar" className="gap-3">
      <SidebarHeader className="gap-3">
        <SidebarHeaderRow>
          <SidebarToggle collapseLabel="Collapse sidebar" expandLabel="Expand sidebar" />
        </SidebarHeaderRow>
        <SidebarSearch className="h-8" label="Search…" onClick={openCommandPalette} />
      </SidebarHeader>

      <AdminSidebarContent account={account} counts={counts} />
    </Sidebar>
  );
}

export function AdminMenuSheet({
  account,
  counts,
  onOpenChange,
  open,
}: AdminSidebarProps & { onOpenChange: (open: boolean) => void; open: boolean }) {
  return (
    <SidePanel onOpenChange={onOpenChange} open={open}>
      <SidePanelContent className="gap-3 overflow-hidden p-3 data-[side=right]:w-60" side="right">
        <SidePanelTitle className="sr-only">Menu</SidePanelTitle>
        <AdminSidebarContent
          account={account}
          counts={counts}
          onNavigate={() => onOpenChange(false)}
        />
      </SidePanelContent>
    </SidePanel>
  );
}
