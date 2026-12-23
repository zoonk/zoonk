import { type MouseEvent } from "react";
import { tabStorage } from "../_utils/device-storage";

/*
 * "Back" uses the Navigation API, so the page returns as the learner left it; browsers without it
 * follow the back link's address.
 */

/** Tab-scoped marks survive the router's history.replaceState and a reload. */
const APP_ENTRIES_KEY = "zoonk-app-entries";

function getMarks(): Record<string, unknown> {
  const marks = tabStorage.getJson(APP_ENTRIES_KEY);

  return typeof marks === "object" && marks !== null
    ? Object.fromEntries(Object.entries(marks))
    : {};
}

function getAppMark(entry: NavigationHistoryEntry | null) {
  const mark = entry ? getMarks()[entry.key] : null;

  if (
    !entry?.url ||
    typeof mark !== "object" ||
    mark === null ||
    !("path" in mark) ||
    mark.path !== getPathname(entry.url)
  ) {
    return null;
  }

  return mark;
}

function getNavigation(): Navigation | null {
  const { navigation } = globalThis as Partial<Pick<Window, "navigation">>;
  return navigation?.currentEntry ? navigation : null;
}

function isAppEntry(entry: NavigationHistoryEntry): boolean {
  return getAppMark(entry) !== null;
}

function getPathAndSearch(url: string): string {
  const { pathname, search } = new URL(url, globalThis.location.href);
  return `${pathname}${search}`;
}

function getPathname(url: string): string {
  return new URL(url, globalThis.location.href).pathname;
}

function getAppSection(entry: NavigationHistoryEntry | null): string | undefined {
  const mark = getAppMark(entry);
  return mark && "section" in mark && typeof mark.section === "string" ? mark.section : undefined;
}

function isOtherAppPage({
  entry,
  here,
  section,
}: {
  entry: NavigationHistoryEntry;
  here: string;
  section?: string;
}): boolean {
  return (
    entry.url !== null &&
    isAppEntry(entry) &&
    getPathname(entry.url) !== here &&
    !(section !== undefined && getAppSection(entry) === section)
  );
}

/** The host calls it on each app page, grouping a section's pages by `section`. */
export function markAppEntry(section?: string): void {
  const navigation = getNavigation();
  const entry = navigation?.currentEntry;

  if (!(navigation && entry?.url)) {
    return;
  }

  const kept = new Set(navigation.entries().map((item) => item.key));
  const marks = Object.fromEntries(Object.entries(getMarks()).filter(([key]) => kept.has(key)));
  const path = getPathname(entry.url);
  const current = getAppMark(entry) ?? {};

  tabStorage.set(
    APP_ENTRIES_KEY,
    JSON.stringify({ ...marks, [entry.key]: { ...current, path, section } }),
  );
}

/** Returns whether it went back; otherwise the link navigates. */
export function goBackTo(href: string): boolean {
  const navigation = getNavigation();
  const index = navigation?.currentEntry?.index ?? 0;
  const previous = index > 0 ? navigation?.entries()[index - 1] : null;

  if (!previous?.url || getPathAndSearch(previous.url) !== getPathAndSearch(href)) {
    return false;
  }

  globalThis.history.back();
  return true;
}

/** A plain click returns through history when the page behind is the link's own, as it was left. */
export function goBackOnClick(event: MouseEvent<HTMLAnchorElement>): void {
  const isPlainClick =
    event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

  if (!event.defaultPrevented && isPlainClick && goBackTo(event.currentTarget.href)) {
    event.preventDefault();
  }
}

function findAppEntryBehind(navigation: Navigation | null): NavigationHistoryEntry | undefined {
  const index = navigation?.currentEntry?.index ?? 0;
  const entries = navigation?.entries().slice(0, index) ?? [];
  const here = getPathname(globalThis.location.href);
  const section = getAppSection(navigation?.currentEntry ?? null);

  return entries.findLast((candidate) => isOtherAppPage({ entry: candidate, here, section }));
}

/** Returns to the app page outside this section, optionally requiring the link's own address. */
export function goBackToApp(href?: string): boolean {
  const navigation = getNavigation();
  const entry = findAppEntryBehind(navigation);

  if (
    !(navigation && entry?.url) ||
    (href && getPathAndSearch(entry.url) !== getPathAndSearch(href))
  ) {
    return false;
  }

  // A traversal the router cuts short has nothing left to do: the page it lands on is current.
  const traversal = navigation.traverseTo(entry.key);
  traversal.committed?.catch(() => null);
  traversal.finished?.catch(() => null);
  return true;
}
