import { type LucideIcon } from "lucide-react";

/** One of the pages an app's frame lists, for an app whose people work in places instead of goals. */
export type FramePlace = {
  /** Other addresses that belong to it though they don't start with its own. */
  covers?: readonly string[];
  /** It's marked only on its own address, as the parent of every other place is. */
  exact?: boolean;
  href: string;
  icon: LucideIcon;
  label: string;
  /** A phone's tab bar holds it; the others are behind More. */
  tab: boolean;
};

/** A link out of the places, such as a company's public page. */
export type PlaceLink = Pick<FramePlace, "href" | "icon" | "label">;

/** The page itself, or one opened from it. */
export function isUnder(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** The path is unknown (`null`) until a page with an id in its address is open. */
export function isCurrentPlace(
  pathname: string | null,
  { covers = [], exact = false, href }: FramePlace,
): boolean {
  if (pathname === null) {
    return false;
  }

  return exact ? pathname === href : [href, ...covers].some((path) => isUnder(pathname, path));
}
