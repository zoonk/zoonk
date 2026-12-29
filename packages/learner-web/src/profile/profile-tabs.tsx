"use client";

import { PageTab, PageTabs } from "@zoonk/learn/_components/page-tabs";
import { useSelectedLayoutSegments } from "next/navigation";

export type ProfileTab = {
  /** How many things it holds, where nobody would think to look. */
  count?: number;
  href: string;
  label: string;
  /** Its folder under the layout that draws the tabs, or null for the page they open on. */
  segment: string | null;
};

/**
 * A profile's views, each at its own address. Their layout stays as someone goes between them, so
 * only what's under the tabs changes.
 */
export function ProfileTabs({ label, tabs }: { label: string; tabs: readonly ProfileTab[] }) {
  const current = useSelectedLayoutSegments().find((segment) => !segment.startsWith("("));
  const isKnown = tabs.some(({ segment }) => segment === current);

  return (
    <PageTabs label={label}>
      {tabs.map((tab) => (
        <PageTab
          count={tab.count}
          current={isKnown ? tab.segment === current : tab.segment === null}
          href={tab.href}
          key={tab.href}
        >
          {tab.label}
        </PageTab>
      ))}
    </PageTabs>
  );
}
