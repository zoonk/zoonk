"use client";

import { type Allowance, type AllowanceItem } from "@zoonk/core/entitlements/contract";
import { createContext, use, useState } from "react";

type AllowanceActions = {
  startUpload: () => void;
  finishUpload: (outcome: "refresh" | "refused") => void;
};

type AllowanceState = AllowanceActions & {
  allowance: Allowance | null;
  coveredBy: string | null;
};

const AllowanceContext = createContext<AllowanceState | null>(null);

function withSpent(item: AllowanceItem, spent: number): AllowanceItem {
  return {
    ...item,
    remaining: item.remaining === null ? null : Math.max(0, item.remaining - spent),
    usedLast30Days: item.usedLast30Days + spent,
    usedToday: item.usedToday + spent,
    usedTotal: item.usedTotal + spent,
  };
}

/**
 * What the learner's plan allows, for the controls on a page that draw what's left beside them. What
 * the page itself used counts at once, until the server's next read of it arrives.
 */
export function AllowanceProvider({
  allowance,
  children,
  coveredBy = null,
  refresh,
}: {
  allowance: Allowance | null;
  children: React.ReactNode;
  /** The company that pays for what they learn alone. */
  coveredBy?: string | null;
  refresh: () => void;
}) {
  const [read, setRead] = useState(allowance);

  const [pending, setPending] = useState(0);
  const [settled, setSettled] = useState(0);

  if (allowance !== read) {
    setRead(allowance);
    setSettled(0);
  }

  const startUpload = () => setPending((count) => count + 1);

  const finishUpload = (outcome: "refresh" | "refused") => {
    setPending((count) => count - 1);

    if (outcome === "refresh") {
      setSettled((count) => count + 1);
      refresh();
    }
  };

  const shown = allowance && {
    ...allowance,
    items: allowance.items.map((item) =>
      item.kind === "upload" ? withSpent(item, pending + settled) : item,
    ),
  };

  return (
    <AllowanceContext value={{ allowance: shown, coveredBy, finishUpload, startUpload }}>
      {children}
    </AllowanceContext>
  );
}

export function useLearnerAllowance(): Allowance | null {
  return use(AllowanceContext)?.allowance ?? null;
}

export function useCoveredBy(): string | null {
  return use(AllowanceContext)?.coveredBy ?? null;
}

export function useAllowanceActions(): AllowanceActions {
  return use(AllowanceContext) ?? { finishUpload: noSpend, startUpload: noSpend };
}

function noSpend() {
  // Outside a provider nothing draws what's left.
}
