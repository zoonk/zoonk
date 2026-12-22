"use client";

import { LearnLink } from "@zoonk/learn/learn-link";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { useDashboard } from "./dashboard-context";

/** Whose dashboard this is; it opens Home. */
export function DashboardCompany() {
  const dashboard = useDashboard();

  if (!dashboard) {
    return (
      <span aria-hidden="true" className="flex min-w-0 items-center gap-2.5 px-1">
        <Skeleton className="size-7 shrink-0 rounded-[22%]" />
        <Skeleton className="h-3.5 w-24 rounded-sm" />
      </span>
    );
  }

  const { color, logo, name } = dashboard.company;

  return (
    <LearnLink
      className="focus-visible:ring-ring/50 hit-area relative flex min-w-0 items-center gap-2.5 rounded-md px-1 outline-none focus-visible:ring-[3px]"
      href="/dashboard"
    >
      <CompanyMark className="size-7" color={color} logo={logo} name={name} />
      <span className="truncate text-sm font-semibold">{name}</span>
    </LearnLink>
  );
}
