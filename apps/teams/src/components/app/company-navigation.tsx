"use client";

import {
  PlaceSideLink,
  PlaceSideNavigation,
  PlaceTabBar,
  PlaceTabBarSkeleton,
} from "@zoonk/learn/shell/place-navigation";
import { WithPathname } from "@zoonk/learner-web/frame/with-pathname";
import { SIDEBAR_ITEM_CLASS } from "@zoonk/ui/components/sidebar";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { useExtracted } from "next-intl";
import { AfterPage } from "./company-context";
import { useCompanyPlaces } from "./company-places";

const SKELETON_ROWS = ["today", "courses", "practice"];

function useNavigationLabel() {
  const t = useExtracted();

  return t({
    description: "Names the app's main navigation for screen readers.",
    message: "Main menu",
  });
}

function NavigationSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-0.5">
      {SKELETON_ROWS.map((row) => (
        <span className={SIDEBAR_ITEM_CLASS} key={row}>
          <Skeleton className="size-4 rounded-sm" />
          <Skeleton className="h-3 w-20 rounded-sm" />
        </span>
      ))}
    </div>
  );
}

function SideNavigation() {
  const label = useNavigationLabel();
  const mine = useCompanyPlaces();

  return (
    mine && (
      <WithPathname>
        {(pathname) => (
          <PlaceSideNavigation label={label} pathname={pathname} places={mine.places} />
        )}
      </WithPathname>
    )
  );
}

export function CompanySideNavigation() {
  return (
    <AfterPage fallback={<NavigationSkeleton />}>
      <SideNavigation />
    </AfterPage>
  );
}

function SideFooter() {
  const settings = useCompanyPlaces()?.settings;

  return (
    settings && (
      <WithPathname>
        {(pathname) => <PlaceSideLink pathname={pathname} place={settings} />}
      </WithPathname>
    )
  );
}

export function CompanySideFooter() {
  return (
    <AfterPage fallback={null}>
      <SideFooter />
    </AfterPage>
  );
}

function TabBar() {
  const label = useNavigationLabel();
  const mine = useCompanyPlaces();

  if (!mine) {
    return null;
  }

  const places = mine.settings ? [...mine.places, mine.settings] : mine.places;

  return (
    <WithPathname>
      {(pathname) => <PlaceTabBar label={label} pathname={pathname} places={places} />}
    </WithPathname>
  );
}

export function CompanyTabBar() {
  return (
    <AfterPage fallback={<PlaceTabBarSkeleton />}>
      <TabBar />
    </AfterPage>
  );
}
