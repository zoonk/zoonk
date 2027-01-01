"use client";

import { SIDEBAR_ITEM_CLASS } from "@zoonk/ui/components/sidebar";
import { SidebarTooltip } from "@zoonk/ui/components/sidebar-toggle";
import { LearnLink } from "../learn-link";
import { PlaceMoreTab } from "./place-more-tab";
import { type FramePlace, type PlaceLink, isCurrentPlace } from "./places";
import {
  PENDING_NAVIGATION_CLASS,
  TAB_BAR_ITEM_CLASS,
  TabBar,
  TabBarIcon,
  TabBarSlot,
  TabBarTitle,
} from "./tab-bar";

/** `pathname` has no language, as an app's own `usePathname` gives it. */
type PlacesProps = { label: string; pathname: string | null; places: readonly FramePlace[] };

export function PlaceSideLink({ pathname, place }: { pathname: string | null; place: FramePlace }) {
  const { href, icon: Icon, label } = place;

  return (
    <SidebarTooltip label={label}>
      <LearnLink
        aria-current={isCurrentPlace(pathname, place) ? "page" : undefined}
        className={SIDEBAR_ITEM_CLASS}
        href={href}
      >
        <Icon aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate">{label}</span>
      </LearnLink>
    </SidebarTooltip>
  );
}

export function PlaceSideNavigation({ label, pathname, places }: PlacesProps) {
  return (
    <nav aria-label={label} className={PENDING_NAVIGATION_CLASS}>
      <ul className="flex flex-col gap-0.5">
        {places.map((place) => (
          <li key={place.href}>
            <PlaceSideLink pathname={pathname} place={place} />
          </li>
        ))}
      </ul>
    </nav>
  );
}

function PlaceTab({ pathname, place }: { pathname: string | null; place: FramePlace }) {
  const { href, icon: Icon, label } = place;

  return (
    <LearnLink
      aria-current={isCurrentPlace(pathname, place) ? "page" : undefined}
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

const NO_LINKS: readonly PlaceLink[] = [];

/**
 * `links` lead out of the places, from the end of More. Someone with one place needs no tabs.
 */
export function PlaceTabBar({
  label,
  links = NO_LINKS,
  pathname,
  places,
}: PlacesProps & { links?: readonly PlaceLink[] }) {
  const behindMore = places.filter(({ tab }) => !tab);

  if (places.length + links.length <= 1) {
    return null;
  }

  return (
    <TabBar aria-label={label}>
      {places
        .filter(({ tab }) => tab)
        .map((place) => (
          <TabBarSlot key={place.href}>
            <PlaceTab pathname={pathname} place={place} />
          </TabBarSlot>
        ))}
      {behindMore.length + links.length > 0 && (
        <TabBarSlot>
          <PlaceMoreTab links={links} pathname={pathname} places={behindMore} />
        </TabBarSlot>
      )}
    </TabBar>
  );
}

/** The bar's own room before it's known what goes in it, so a button over it doesn't jump when it comes. */
export function PlaceTabBarSkeleton() {
  return <TabBar aria-hidden="true" />;
}
