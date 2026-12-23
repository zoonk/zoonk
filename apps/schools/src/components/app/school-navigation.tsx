"use client";

import { PlaceSideNavigation, PlaceTabBar } from "@zoonk/learn/shell/place-navigation";
import { type FramePlace } from "@zoonk/learn/shell/places";
import { WithPathname } from "@zoonk/learner-web/frame/with-pathname";
import { SunIcon } from "lucide-react";
import { useExtracted } from "next-intl";

function useSchoolPlaces(): FramePlace[] {
  const t = useExtracted();
  return [{ href: "/today", icon: SunIcon, label: t("Today"), tab: true }];
}

function useNavigationLabel() {
  const t = useExtracted();

  return t({
    description: "Names the app's main navigation for screen readers.",
    message: "Main menu",
  });
}

export function SchoolSideNavigation() {
  const label = useNavigationLabel();
  const places = useSchoolPlaces();

  return (
    <WithPathname>
      {(pathname) => <PlaceSideNavigation label={label} pathname={pathname} places={places} />}
    </WithPathname>
  );
}

export function SchoolTabBar() {
  const label = useNavigationLabel();
  const places = useSchoolPlaces();

  return (
    <WithPathname>
      {(pathname) => <PlaceTabBar label={label} pathname={pathname} places={places} />}
    </WithPathname>
  );
}
