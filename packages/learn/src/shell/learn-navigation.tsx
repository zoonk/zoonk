"use client";

import { BusyIcon } from "@zoonk/ui/components/button";
import { SIDEBAR_ITEM_CLASS } from "@zoonk/ui/components/sidebar";
import { SidebarTooltip } from "@zoonk/ui/components/sidebar-toggle";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { shortcutKeys } from "@zoonk/ui/lib/shortcuts";
import { cn } from "@zoonk/ui/lib/utils";
import { DumbbellIcon, RouteIcon, SearchIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useAppLocale } from "../_utils/locale";
import { BuddyArt } from "../buddies/buddy-art";
import { type MissionsCount, MissionsRing } from "../buddies/missions-ring";
import { type LearnBuddy, useBuddyName } from "../buddies/use-buddy-name";
import { useLearnRoutes } from "../learn-context";
import { LearnLink } from "../learn-link";
import { LEARN_TABS, type LearnTab } from "./learn-tabs";
import {
  PENDING_NAVIGATION_CLASS,
  TAB_BAR_ITEM_CLASS,
  TabBar,
  TabBarIcon,
  TabBarSlot,
  TabBarTitle,
} from "./tab-bar";
import { usePageNames } from "./use-page-names";

/** Undefined until the learner’s own buddy is known. */
type TabBuddy = LearnBuddy | null | undefined;

export type LearnTabMissions = MissionsCount | null;

type LearnNavigationProps = {
  activeTab: LearnTab | null;
  buddy?: TabBuddy;
  missions?: LearnTabMissions;
};

function TabLabel({ buddy, tab }: Pick<LearnNavigationProps, "buddy"> & { tab: LearnTab }) {
  const t = useExtracted();
  const names = usePageNames();
  const buddyName = useBuddyName(buddy ?? null);

  if (tab !== "buddy") {
    return names[tab];
  }

  return buddy === undefined ? t("Buddy") : buddyName;
}

/**
 * A marked tab's fill is the placeholders' own color, so on it they draw darker. Only the first
 * paint draws them, before a tap can mark a tab any way but `data-held`.
 */
const PENDING_BUDDY_CLASS =
  "[[aria-current=page]_&]:bg-foreground/10 [[data-held]_&]:bg-foreground/10";

function PendingBuddyName({ className }: { className: string }) {
  const t = useExtracted();

  return (
    <>
      <span className="sr-only">{t("Buddy")}</span>
      <span aria-hidden="true" className="flex h-lh items-center">
        <Skeleton as="span" className={cn("h-2.5 rounded-sm", PENDING_BUDDY_CLASS, className)} />
      </span>
    </>
  );
}

function TabTitle({
  buddy,
  pendingClassName,
  tab,
}: Pick<LearnNavigationProps, "buddy"> & { pendingClassName: string; tab: LearnTab }) {
  if (tab === "buddy" && buddy === undefined) {
    return <PendingBuddyName className={pendingClassName} />;
  }

  return <TabLabel buddy={buddy} tab={tab} />;
}

function MissionsLabel({ missions }: { missions: MissionsCount }) {
  const t = useExtracted();

  return (
    <span className="sr-only">
      {t(
        "{done, plural, =0 {# of {total} missions today} one {# of {total} missions today} other {# of {total} missions today}}",
        { done: missions.done, total: String(missions.total) },
      )}
    </span>
  );
}

const GLYPH_SIZES = {
  md: { face: "size-5", icon: "size-5", ring: "size-5 shrink-0", ringedFace: "size-4" },
  sm: { face: "size-4", icon: "size-4", ring: "size-4 shrink-0", ringedFace: "size-3" },
} as const;

function TabIcon({
  buddy,
  missions,
  size,
  tab,
}: Pick<LearnNavigationProps, "buddy" | "missions"> & { size: "md" | "sm"; tab: LearnTab }) {
  const sizes = GLYPH_SIZES[size];
  const ringed = tab === "buddy" && Boolean(missions);
  const faceClass = ringed ? sizes.ringedFace : sizes.face;

  if (tab === "learn") {
    return <RouteIcon aria-hidden="true" className={sizes.icon} />;
  }

  if (tab === "practice") {
    return <DumbbellIcon aria-hidden="true" className={sizes.icon} />;
  }

  if (buddy === undefined) {
    return (
      <Skeleton
        aria-hidden="true"
        as="span"
        className={cn(sizes.face, "rounded-full", PENDING_BUDDY_CLASS)}
      />
    );
  }

  const face = <BuddyArt buddy={buddy} className={faceClass} view="face" />;

  if (!missions) {
    return face;
  }

  return (
    <MissionsRing className={sizes.ring} missions={missions}>
      {face}
    </MissionsRing>
  );
}

const SIDE_TAB_ITEM_CLASS = cn(
  SIDEBAR_ITEM_CLASS,
  "has-data-link-pending:bg-muted has-data-link-pending:text-foreground data-held:bg-muted data-held:text-foreground",
);

function SideTab({ activeTab, buddy, missions, tab }: LearnNavigationProps & { tab: LearnTab }) {
  const routes = useLearnRoutes();

  return (
    <SidebarTooltip label={<TabLabel buddy={buddy} tab={tab} />}>
      <LearnLink
        aria-current={tab === activeTab ? "page" : undefined}
        className={SIDE_TAB_ITEM_CLASS}
        data-slot="sidebar-item"
        href={routes[tab]}
      >
        <span className="flex size-4 shrink-0 items-center justify-center">
          <TabIcon buddy={buddy} missions={missions} size="sm" tab={tab} />
        </span>
        <span className="min-w-0 flex-1 truncate">
          <TabTitle buddy={buddy} pendingClassName="w-16" tab={tab} />
        </span>
        {tab === "buddy" && missions && <MissionsLabel missions={missions} />}
      </LearnLink>
    </SidebarTooltip>
  );
}

/** Place it inside `Sidebar`. */
export function LearnSideNavigation({
  listsPractice = false,
  ...props
}: LearnNavigationProps & {
  /** The sidebar lists what Practice holds under a title of its own, in the tab's place. */
  listsPractice?: boolean;
}) {
  const t = useExtracted();
  const locale = useAppLocale();

  return (
    <nav
      aria-label={t("Learning tabs")}
      className={PENDING_NAVIGATION_CLASS}
      data-slot="learn-side-navigation"
      lang={locale}
    >
      <ul className="flex flex-col gap-0.5">
        {LEARN_TABS.filter((tab) => tab !== "practice" || !listsPractice).map((tab) => (
          <li key={tab}>
            <SideTab {...props} tab={tab} />
          </li>
        ))}
      </ul>
    </nav>
  );
}

function TabBarSearch({ onSearch }: { onSearch: () => void }) {
  const t = useExtracted();

  return (
    <button
      aria-haspopup="dialog"
      aria-keyshortcuts={shortcutKeys("search")}
      className={TAB_BAR_ITEM_CLASS}
      onClick={onSearch}
      type="button"
    >
      <TabBarIcon>
        <BusyIcon>
          <SearchIcon aria-hidden="true" className="size-5" />
        </BusyIcon>
      </TabBarIcon>
      <TabBarTitle>
        {t({
          description: "The search item at the end of the phone's tab bar, after the tabs.",
          message: "Search",
        })}
      </TabBarTitle>
    </button>
  );
}

function BottomTab({ activeTab, buddy, missions, tab }: LearnNavigationProps & { tab: LearnTab }) {
  const routes = useLearnRoutes();
  const customName = tab === "buddy" && Boolean(buddy?.name);

  return (
    <LearnLink
      aria-current={tab === activeTab ? "page" : undefined}
      className={TAB_BAR_ITEM_CLASS}
      href={routes[tab]}
    >
      <TabBarIcon>
        <TabIcon buddy={buddy} missions={missions} size="md" tab={tab} />
      </TabBarIcon>
      <TabBarTitle
        className={cn(
          customName &&
            "truncate text-nowrap @max-xs/tabs:line-clamp-2 @max-xs/tabs:max-h-[2lh] @max-xs/tabs:overflow-hidden @max-xs/tabs:text-wrap @max-xs/tabs:wrap-anywhere @max-xs/tabs:hyphens-none",
        )}
        data-custom={customName || undefined}
      >
        <TabTitle buddy={buddy} pendingClassName="mx-auto w-10" tab={tab} />
      </TabBarTitle>
      {tab === "buddy" && missions && <MissionsLabel missions={missions} />}
    </LearnLink>
  );
}

export function LearnBottomNavigation({
  onSearch,
  ...props
}: LearnNavigationProps & { onSearch?: () => void }) {
  const t = useExtracted();
  const locale = useAppLocale();

  return (
    <TabBar aria-label={t("Learning tabs")} lang={locale}>
      {LEARN_TABS.map((tab) => (
        <TabBarSlot key={tab}>
          <BottomTab {...props} tab={tab} />
        </TabBarSlot>
      ))}
      {onSearch && (
        <TabBarSlot>
          <TabBarSearch onSearch={onSearch} />
        </TabBarSlot>
      )}
    </TabBar>
  );
}
