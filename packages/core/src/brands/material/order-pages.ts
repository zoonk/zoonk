import { readPathUnder, toPath } from "../../library/products/site-addresses";
import { toAddressKey } from "../documents/_utils/site-addresses";

/** A page of a site, or a file, which has no address. */
export type SourcePage = {
  id: string;
  /** The pages beside it and under it, in the order it lists them. */
  links: readonly string[];
  text: string;
  title: string;
  url: string | null;
};

/** Under this share of its folder, a page's links are what it talks about, not a menu. */
const MENU = 0.5;

type Placed = { page: SourcePage; path: string };

const isBelow = (one: Placed, other: Placed) => one.path.startsWith(`${other.path}/`);
const isBeside = (one: Placed, folder: string) => one.path.startsWith(`${folder}/`);

/** Pages in the order one list has them, and the page they're all under when it's that page's own list. */
type Order = { listed: Placed[]; under: Placed | null };

/** The orders each page knows: its own pages', and its folder's where it has the menu of it. */
function listOrders(placed: readonly Placed[]): Placed[][] {
  const byKey = new Map(placed.map((one) => [toAddressKey(one.page.url ?? ""), one]));
  const sizes = new Map<string, number>();

  const sizeOf = (folder: string) => {
    const size = sizes.get(folder) ?? placed.filter((one) => isBeside(one, folder)).length;
    sizes.set(folder, size);
    return size;
  };

  const orders = placed.flatMap((one): Order[] => {
    const near = [...new Set(one.page.links.flatMap((url) => byKey.get(toAddressKey(url)) ?? []))];
    const folder = one.path.replace(/\/[^/]*$/u, "");
    const own = near.filter((other) => isBelow(other, one));

    return [
      ...(own.length > 0 ? [{ listed: own, under: one }] : []),
      ...(near.length >= sizeOf(folder) * MENU ? [{ listed: near, under: null }] : []),
    ];
  });

  // Most pages of a site repeat its menu, which is surer than a list as long that one page has.
  const repeated = Map.groupBy(orders, ({ listed }) => listed.map(({ page }) => page.id).join(","));

  return [...repeated.values()]
    .toSorted(
      (ones, others) =>
        (others[0]?.listed.length ?? 0) - (ones[0]?.listed.length ?? 0) ||
        others.length - ones.length,
    )
    .map((same) => {
      const under = same.find((order) => order.under)?.under;
      return [...(under ? [under] : []), ...(same[0]?.listed ?? [])];
    });
}

/** After what's before it in its list, and everything under that. First, it goes before all that's next. */
function findPlace(
  merged: readonly Placed[],
  { order, place }: { order: readonly Placed[]; place: number },
): number {
  const before = order.slice(0, place).findLast((one) => merged.includes(one));

  if (before) {
    const from = merged.indexOf(before) + 1;
    const until = merged.slice(from).findIndex((one) => !isBelow(one, before));
    return until === -1 ? merged.length : from + until;
  }

  const after = new Set(order.slice(place + 1));
  const next = merged.findIndex((one) => after.has(one));
  return next === -1 ? merged.length : next;
}

/**
 * Pages in the order their company lists them, each index right before its own. The longest list
 * leads, and the others add what it lacks. Pages in none stay after.
 */
export function orderPages(pages: readonly SourcePage[]): SourcePage[] {
  const placed = pages.flatMap((page) => (page.url ? [{ page, path: toPath(page.url) }] : []));
  const merged: Placed[] = [];

  for (const order of listOrders(placed)) {
    for (const [place, one] of order.entries()) {
      if (!merged.includes(one)) {
        merged.splice(findPlace(merged, { order, place }), 0, one);
      }
    }
  }

  const ordered = new Set(merged.map(({ page }) => page));
  return [...ordered, ...pages.filter((page) => !ordered.has(page))];
}

export type SiteSection = { address: string; pageIds: string[]; title: string };

const LEAST_PAGES = 2;

const isUnder = (page: SourcePage, base: string) =>
  page.url !== null && Boolean(readPathUnder({ base, url: page.url }));

function toSectionTitle(folder: string, index: SourcePage | undefined): string {
  return index?.title ?? folder.replaceAll(/[-_]+/gu, " ").trim();
}

/** The folders of a site that each hold a course's worth of pages, for someone to pick from. */
export function listSections({
  base,
  pages,
}: {
  base: string;
  pages: readonly SourcePage[];
}): SiteSection[] {
  const folders = Map.groupBy(
    pages.filter((page) => isUnder(page, base)),
    ({ url }) => (readPathUnder({ base, url: url ?? "" }) ?? "").split("/").find(Boolean) ?? "",
  );

  const sections = [...folders].flatMap(([folder, own]) => {
    const address = new URL(
      `${new URL(base).pathname.replace(/\/$/u, "")}/${folder}`,
      base,
    ).toString();

    const index = own.find(({ url }) => url && toAddressKey(url) === toAddressKey(address));
    const lessons = own.filter((page) => page !== index);

    return lessons.length < LEAST_PAGES
      ? []
      : [{ address, pageIds: lessons.map(({ id }) => id), title: toSectionTitle(folder, index) }];
  });

  const [only, another] = sections;

  const inside = only && !another ? listSections({ base: only.address, pages }) : [];
  return inside.length > 0 ? inside : sections;
}
