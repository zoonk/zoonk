"use client";

import { PlaceIdentity, PlaceIdentitySkeleton } from "@zoonk/learn/shell/place-identity";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { useDashboard } from "./dashboard-context";

export function DashboardCompany() {
  const dashboard = useDashboard();

  if (!dashboard) {
    return <PlaceIdentitySkeleton />;
  }

  const { color, logo, name } = dashboard.company;

  return (
    <PlaceIdentity
      href="/dashboard"
      mark={<CompanyMark className="size-7" color={color} logo={logo} name={name} />}
      name={name}
    />
  );
}
