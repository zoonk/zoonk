"use client";

import { PlaceSideNavigation, PlaceTabBar } from "@zoonk/learn/shell/place-navigation";
import { type FramePlace } from "@zoonk/learn/shell/places";
import { WithPathname } from "@zoonk/learner-web/frame/with-pathname";
import { BookOpenIcon, SunIcon, UsersIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** What this person may open here, read where the frame is drawn. */
export type SchoolMenu = {
  people: boolean;
  /** A student's own subjects. */
  subjects: boolean;
};

function useSchoolPlaces({ people, subjects }: SchoolMenu): FramePlace[] {
  const t = useExtracted();

  return [
    { href: "/today", icon: SunIcon, label: t("Today"), tab: true },
    ...(people ? [{ href: "/people", icon: UsersIcon, label: t("People"), tab: true }] : []),
    ...(subjects
      ? [{ href: "/subjects", icon: BookOpenIcon, label: t("Subjects"), tab: true }]
      : []),
  ];
}

function useNavigationLabel() {
  const t = useExtracted();

  return t({
    description: "Names the app's main navigation for screen readers.",
    message: "Main menu",
  });
}

export function SchoolSideNavigation({ menu }: { menu: SchoolMenu }) {
  const label = useNavigationLabel();
  const places = useSchoolPlaces(menu);

  return (
    <WithPathname>
      {(pathname) => <PlaceSideNavigation label={label} pathname={pathname} places={places} />}
    </WithPathname>
  );
}

export function SchoolTabBar({ menu }: { menu: SchoolMenu }) {
  const label = useNavigationLabel();
  const places = useSchoolPlaces(menu);

  return (
    <WithPathname>
      {(pathname) => <PlaceTabBar label={label} pathname={pathname} places={places} />}
    </WithPathname>
  );
}
