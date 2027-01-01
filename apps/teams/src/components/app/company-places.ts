"use client";

import { getCompanyPath } from "@/lib/company-paths";
import { PLACE_PATHS, type PlaceId, getPlaces, runsCompany } from "@/lib/places";
import { type FramePlace } from "@zoonk/learn/shell/places";
import {
  HouseIcon,
  LibraryBigIcon,
  type LucideIcon,
  MicIcon,
  SettingsIcon,
  ShieldCheckIcon,
  UsersRoundIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useCompany } from "./company-context";

const ICONS: Record<PlaceId, LucideIcon> = {
  courses: LibraryBigIcon,
  home: HouseIcon,
  people: UsersRoundIcon,
  practice: MicIcon,
  required: ShieldCheckIcon,
  settings: SettingsIcon,
  team: UsersRoundIcon,
};

/** Asked on Home, about a course. */
const STILL_RIGHT = "/courses/*/still-right";

/** Theirs, from the menu under their face. */
const CERTIFICATES = "/courses/certificates";

/** A page opened from a place and not under it goes here. */
const COVERS: Partial<Record<PlaceId, readonly string[]>> = {
  courses: ["/approve"],
  home: ["/first-month", "/learn", "/what-they-see", "/questions", CERTIFICATES, STILL_RIGHT],
  settings: ["/history"],
  team: ["/people"],
};

const LEAVES: Partial<Record<PlaceId, readonly string[]>> = {
  courses: [CERTIFICATES, STILL_RIGHT],
};

export function usePlaceNames(): Record<PlaceId, string> {
  const t = useExtracted();

  return {
    courses: t("Courses"),
    home: t({ description: "[app-home] The first page of a company's app.", message: "Home" }),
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
      description:
        "The page of trainings a law or the company asks everybody for. One short word, such as “Pflicht” in German: a phone's menu has room for ten letters.",
      message: "Required",
    }),
    settings: t("Settings"),
    team: t({ description: "The page of the team somebody leads.", message: "Team" }),
  };
}

export function useCompanyPlaces(): { places: FramePlace[]; settings: FramePlace | null } | null {
  const names = usePlaceNames();
  const open = useCompany();

  if (!open) {
    return null;
  }

  const { current } = open;

  const toPaths = (paths?: readonly string[]) =>
    paths?.map((path) => getCompanyPath(current.address, path));

  const toPlace = (id: PlaceId): FramePlace => ({
    covers: toPaths(COVERS[id]),
    exact: id === "home",
    href: getCompanyPath(current.address, PLACE_PATHS[id]),
    icon: ICONS[id],
    label: names[id],
    leaves: toPaths(LEAVES[id]),
    tab: true,
  });

  return {
    places: getPlaces(current).map((id) => toPlace(id)),
    settings: runsCompany(current) ? toPlace("settings") : null,
  };
}
