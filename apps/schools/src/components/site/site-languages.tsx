"use client";

import { PageLanguages } from "@zoonk/learner-web/components/page-languages";
import { usePathname } from "@zoonk/learner-web/i18n/navigation";

export function SiteLanguages({ label }: { label: string }) {
  return <PageLanguages href={usePathname()} label={label} />;
}
