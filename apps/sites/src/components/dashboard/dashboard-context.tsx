"use client";

import { CHANGE_ACTIONS } from "@/lib/dashboard/editor-actions";
import { type BrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { createContext, use } from "react";

type Dashboard = BrandDashboard & {
  /** Where someone on several teams picks another one. */
  companiesUrl: string;
};

/**
 * From the layout, so the server runs them on every page: an edit's Undo is still up after the person
 * goes to another one.
 */
const ChangeActionsContext = createContext<typeof CHANGE_ACTIONS | null>(null);

/** Null while the company and the person are still being read, so the frame draws their room. */
const DashboardContext = createContext<Dashboard | null>(null);

export function DashboardProvider({
  children,
  dashboard,
}: {
  children: React.ReactNode;
  dashboard: Dashboard;
}) {
  return (
    <ChangeActionsContext value={CHANGE_ACTIONS}>
      <DashboardContext value={dashboard}>{children}</DashboardContext>
    </ChangeActionsContext>
  );
}

export function useChangeActions() {
  const actions = use(ChangeActionsContext);

  if (!actions) {
    throw new Error("Only a page of the dashboard can publish changes.");
  }

  return actions;
}

export function useDashboard(): Dashboard | null {
  return use(DashboardContext);
}
