import { type LucideIcon } from "lucide-react";

/** One of the pages an app's frame lists, for an app whose people work in places instead of goals. */
export type FramePlace = {
  /** Other addresses that belong to it though they don't start with its own. `*` is any one part, such as an id. */
  covers?: readonly string[];
  /** It's marked only on its own address, as the parent of every other place is. */
  exact?: boolean;
  href: string;
  icon: LucideIcon;
  label: string;
  /** Addresses that start with its own and belong to another place, which covers them. */
  leaves?: readonly string[];
  /** A phone's tab bar holds it; the others are behind More. */
  tab: boolean;
};

/** A link out of the places, such as a company's public page. */
export type PlaceLink = Pick<FramePlace, "href" | "icon" | "label">;

function isUnder(pathname: string, href: string): boolean {
  const parts = pathname.split("/");
  return href.split("/").every((part, index) => part === "*" || part === parts[index]);
}

/** The path is unknown (`null`) until a page with an id in its address is open. */
export function isCurrentPlace(
  pathname: string | null,
  { covers = [], exact = false, href, leaves = [] }: FramePlace,
): boolean {
  if (pathname === null) {
    return false;
  }

  if (covers.some((path) => isUnder(pathname, path))) {
    return true;
  }

  return exact
    ? pathname === href
    : isUnder(pathname, href) && !leaves.some((path) => isUnder(pathname, path));
}
