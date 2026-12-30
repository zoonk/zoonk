"use client";

import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { Suspense, use } from "react";
import { useLearnerSite } from "../components/learn/learner-site";
import { DashboardLink, useDashboardLink } from "./company-links";

function TeamMenuItem({ href: promised }: { href: Promise<string | null> }) {
  const href = use(promised);
  const { icon, label } = useDashboardLink();

  return (
    href && (
      <DropdownMenuItem render={<DashboardLink href={href} />}>
        {icon}
        {label}
      </DropdownMenuItem>
    )
  );
}

/** The same way in from the account's menu, for a phone, which has no sidebar. */
export function CompanyDashboardItem() {
  const { company } = useLearnerSite();

  return (
    company && (
      <Suspense fallback={null}>
        <TeamMenuItem href={company.dashboardHref} />
      </Suspense>
    )
  );
}
