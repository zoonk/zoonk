"use client";

import { getDoorPath } from "@/lib/company-paths";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { redirect, usePathname } from "@zoonk/learner-web/i18n/navigation";
import { useParams, useSearchParams } from "next/navigation";

/** Stands in for a page of a company that somebody has a way into and isn't in yet: that way comes first. */
export function LeadIn() {
  const { company } = useParams<{ company: string }>();
  const pathname = usePathname();
  const query = useSearchParams().toString();
  const next = query ? `${pathname}?${query}` : pathname;

  return redirect({ href: getDoorPath(company, next), locale: useAppLocale() });
}
