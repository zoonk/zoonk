"use client";

import { type Allowance, type AllowanceItem } from "@zoonk/core/entitlements/contract";
import { createContext, use, useState } from "react";

type Spent = Partial<Record<AllowanceItem["kind"], number>>;

type AllowanceState = { allowance: Allowance | null; spend: (kind: AllowanceItem["kind"]) => void };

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
}: {
  allowance: Allowance | null;
  children: React.ReactNode;
}) {
  const [read, setRead] = useState(allowance);
  const [spent, setSpent] = useState<Spent>({});

  if (allowance !== read) {
    setRead(allowance);
    setSpent({});
  }

  const shown = allowance && {
    ...allowance,
    items: allowance.items.map((item) => withSpent(item, spent[item.kind] ?? 0)),
  };

  const spend = (kind: AllowanceItem["kind"]) =>
    setSpent((current) => ({ ...current, [kind]: (current[kind] ?? 0) + 1 }));

  return <AllowanceContext value={{ allowance: shown, spend }}>{children}</AllowanceContext>;
}

export function useLearnerAllowance(): Allowance | null {
  return use(AllowanceContext)?.allowance ?? null;
}

/** Counts one use the page just made, so what's left shows it before the next read. */
export function useSpendAllowance(): (kind: AllowanceItem["kind"]) => void {
  return use(AllowanceContext)?.spend ?? noSpend;
}

function noSpend() {
  // Outside a provider nothing draws what's left.
}
