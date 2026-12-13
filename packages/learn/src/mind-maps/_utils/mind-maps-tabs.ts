import { type OwnMindMapView } from "@zoonk/core/mind-maps/own-map-contract";
import { MIND_MAP_TABS, type MindMapTab, buildMindMapsHref, readMindMapTab } from "./mind-map-urls";

/** The maps the learner made themselves, on their own tab, with the maker for a new one. */
export type YoursTab = {
  href: (id: string) => string;
  maker: React.ReactNode;
  maps: readonly OwnMindMapView[];
};

/** The page's tabs: the learner's own maps, then the goal's (`MindMapTab`, which a study deck opens). */
export type MindMapsPageTab = MindMapTab | "yours";

export const YOURS_TAB = "yours";

export function readMindMapsPageTab(value: unknown): MindMapsPageTab | null {
  return value === YOURS_TAB ? YOURS_TAB : readMindMapTab(value);
}

export function buildPageTabHref({ page, tab }: { page: string; tab: MindMapsPageTab }) {
  return tab === YOURS_TAB
    ? `${page}?${new URLSearchParams({ tab }).toString()}`
    : buildMindMapsHref({ page, tab });
}

export const PAGE_TABS: readonly MindMapsPageTab[] = [YOURS_TAB, ...MIND_MAP_TABS];
