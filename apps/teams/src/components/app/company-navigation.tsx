"use client";

import {
  PlaceSideLink,
  PlaceSideNavigation,
  PlaceTabBar,
} from "@zoonk/learn/shell/place-navigation";
import { WithPathname } from "@zoonk/learner-web/frame/with-pathname";
import { SIDEBAR_ITEM_CLASS } from "@zoonk/ui/components/sidebar";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { useExtracted } from "next-intl";
import { useCompanyPlaces } from "./company-places";

const SKELETON_ROWS = ["today", "courses", "practice"];

function useNavigationLabel() {
  const t = useExtracted();

  return t({
    description: "Names the app's main navigation for screen readers.",
    message: "Main menu",
  });
}

export function CompanySideNavigation() {
  const label = useNavigationLabel();
  const mine = useCompanyPlaces();

  if (!mine) {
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

  return (
    <WithPathname>
      {(pathname) => <PlaceSideNavigation label={label} pathname={pathname} places={mine.places} />}
    </WithPathname>
  );
}

export function CompanySideFooter() {
  const settings = useCompanyPlaces()?.settings;

  return (
    settings && (
      <WithPathname>
        {(pathname) => <PlaceSideLink pathname={pathname} place={settings} />}
      </WithPathname>
    )
  );
}

export function CompanyTabBar() {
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
