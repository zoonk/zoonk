"use client";

import { type Allowance, type AllowanceItem } from "@zoonk/core/entitlements/contract";
import { createContext, use, useState } from "react";

type AllowanceActions = { refresh: () => void; spendUpload: (count?: number) => void };

type AllowanceState = AllowanceActions & { allowance: Allowance | null };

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
  refresh,
}: {
  allowance: Allowance | null;
  children: React.ReactNode;
  refresh: () => void;
}) {
  const [read, setRead] = useState(allowance);

  const [uploads, setUploads] = useState<{ spent: number; atRefresh: number | null }>({
    atRefresh: null,
    spent: 0,
  });

  if (allowance !== read) {
    setRead(allowance);

    setUploads({
      atRefresh: null,
      spent: uploads.atRefresh === null ? 0 : Math.max(0, uploads.spent - uploads.atRefresh),
    });
  }

  const shown = allowance && {
    ...allowance,
    items: allowance.items.map((item) =>
      item.kind === "upload" ? withSpent(item, uploads.spent) : item,
    ),
  };

  const spendUpload = (count = 1) =>
    setUploads((current) => ({ ...current, spent: Math.max(0, current.spent + count) }));

  // A retry started while the page reads the allowance belongs to the next count.
  const refreshUploads = () => {
    setUploads((current) => ({ ...current, atRefresh: current.spent }));
    refresh();
  };

  return (
    <AllowanceContext value={{ allowance: shown, refresh: refreshUploads, spendUpload }}>
      {children}
    </AllowanceContext>
  );
}

export function useLearnerAllowance(): Allowance | null {
  return use(AllowanceContext)?.allowance ?? null;
}

/**
 * Counts a use the page just made, so what's left shows it before the next read; a negative count
 * gives back one that didn't happen.
 */
export function useAllowanceActions(): AllowanceActions {
  return use(AllowanceContext) ?? { refresh: noSpend, spendUpload: noSpend };
}

function noSpend() {
  // Outside a provider nothing draws what's left.
}
