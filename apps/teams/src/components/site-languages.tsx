"use client";

import { type LawPath } from "@/lib/laws";
import { type OpenPath } from "@/lib/site-paths";
import { PageLanguages } from "@zoonk/learner-web/components/page-languages";

/** The page says its own `path`: built in another currency, its address isn't the one in the browser. */
export function SiteLanguages({
  path,
  ...languages
}: Omit<React.ComponentProps<typeof PageLanguages>, "href"> & { path: LawPath | OpenPath }) {
  return <PageLanguages {...languages} href={path} />;
}
