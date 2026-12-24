"use client";

import { getCompanyPath } from "@/lib/company-paths";
import { PLACE_PATHS, type PlaceId, getPlaces, hasSettings } from "@/lib/places";
import { type FramePlace } from "@zoonk/learn/shell/places";
import {
  BookOpenIcon,
  ChartColumnIcon,
  type LucideIcon,
  MessagesSquareIcon,
  SettingsIcon,
  ShieldCheckIcon,
  SunIcon,
  UsersIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useCompany } from "./company-context";

const ICONS: Record<PlaceId, LucideIcon> = {
  courses: BookOpenIcon,
  people: UsersIcon,
  practice: MessagesSquareIcon,
  required: ShieldCheckIcon,
  results: ChartColumnIcon,
  settings: SettingsIcon,
  team: UsersIcon,
  today: SunIcon,
};

/** Asked on Today, about a course. */
const STILL_RIGHT = "/courses/*/still-right";

/** Other addresses that belong to a place, after the company's own. A page opened from a place and not under it goes here. */
const COVERS: Partial<Record<PlaceId, readonly string[]>> = {
  courses: ["/learn", "/approve"],
  settings: ["/history"],
  team: ["/people"],
  today: ["/first-month", "/what-they-see", "/questions", STILL_RIGHT],
};

const LEAVES: Partial<Record<PlaceId, readonly string[]>> = { courses: [STILL_RIGHT] };

/** A phone's tab bar has room for five; the others are behind More. */
const PHONE_TABS = 4;

export function usePlaceNames(): Record<PlaceId, string> {
  const t = useExtracted();

  return {
    courses: t("Courses"),
    people: t({
      description: "[coworkers] The page of everybody who works at a company.",
      id: "coworkers",
      message: "People",
    }),
    practice: t({
      description: "[noun] The page of calls and chats somebody practices before the real ones.",
      message: "Practice",
    }),
    required: t({
      description: "The page of trainings a law or the company asks everybody for.",
      message: "Required",
    }),
    results: t("Results"),
    settings: t("Settings"),
    team: t({ description: "The page of the team somebody leads.", message: "My team" }),
    today: t("Today"),
  };
}

/** This person's places at the company on screen, in the sidebar's order. */
export function useCompanyPlaces(): { places: FramePlace[]; settings: FramePlace | null } | null {
  const names = usePlaceNames();
  const open = useCompany();

  if (!open) {
    return null;
  }

  const { current } = open;
  const listed = getPlaces(current);

  const toPaths = (paths?: readonly string[]) =>
    paths?.map((path) => getCompanyPath(current.address, path));

  const toPlace = (id: PlaceId, index: number): FramePlace => ({
    covers: toPaths(COVERS[id]),
    exact: id === "today",
    href: getCompanyPath(current.address, PLACE_PATHS[id]),
    icon: ICONS[id],
    label: names[id],
    leaves: toPaths(LEAVES[id]),
    tab: listed.length <= PHONE_TABS + 1 ? index <= PHONE_TABS : index < PHONE_TABS,
  });

  return {
    places: listed.map((id, index) => toPlace(id, index)),
    settings: hasSettings(current) ? { ...toPlace("settings", 0), tab: false } : null,
  };
}
