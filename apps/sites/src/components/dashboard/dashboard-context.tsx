"use client";

import { type BrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { createContext, use } from "react";

type Dashboard = BrandDashboard & {
  /** Where someone on several teams picks another one. */
  companiesUrl: string;
};

/** Null while the company and the person are still being read, so the frame draws their room. */
const DashboardContext = createContext<Dashboard | null>(null);

export function DashboardProvider({
  children,
  dashboard,
}: {
  children: React.ReactNode;
  dashboard: Dashboard;
}) {
  return <DashboardContext value={dashboard}>{children}</DashboardContext>;
}

export function useDashboard(): Dashboard | null {
  return use(DashboardContext);
}
