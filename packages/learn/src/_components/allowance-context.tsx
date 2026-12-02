"use client";

import { type Allowance } from "@zoonk/core/entitlements/contract";
import { createContext, use } from "react";

const AllowanceContext = createContext<Allowance | null>(null);

/** What the learner's plan allows, for the controls on a page that draw what's left beside them. */
export function AllowanceProvider({
  allowance,
  children,
}: {
  allowance: Allowance | null;
  children: React.ReactNode;
}) {
  return <AllowanceContext value={allowance}>{children}</AllowanceContext>;
}

export function useLearnerAllowance(): Allowance | null {
  return use(AllowanceContext);
}
