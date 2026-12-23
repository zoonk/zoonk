"use client";

import { useLearnerSite } from "./learner-site";

/** The tab's title for a page that only learns its name as it's drawn. The rest get the app's title template. */
export function SiteTitle({ children }: { children: string }) {
  return <title>{`${children} | ${useLearnerSite().name}`}</title>;
}
