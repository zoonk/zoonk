"use client";

import { useSelectedLayoutSegments } from "next/navigation";
import { type SortedSection } from "./page-edits";

/** What can open over the page, one at a time. */
export type Opened =
  | "cv"
  | "details"
  | "order"
  | "photo"
  | "publish"
  | "seen"
  | "share"
  | "unpublish"
  | "work";

const SORTED: readonly SortedSection[] = ["interests", "projects", "skills"];

/** The open tab, when its list has an order of the owner's. */
export function useOpenSection(): SortedSection | null {
  const segments = useSelectedLayoutSegments();
  return SORTED.find((section) => segments.includes(section)) ?? null;
}
