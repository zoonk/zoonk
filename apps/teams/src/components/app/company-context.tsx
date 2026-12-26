"use client";

import { PlanSheetProvider } from "@/components/billing/plan-sheet";
import { runsCompany } from "@/lib/places";
import { type MyCompanies, type MyCompany } from "@zoonk/core/teams/company/my-companies";
import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { Suspense, createContext, use } from "react";
import { SheetHost } from "./sheet-host";

export type CurrentCompany = MyCompanies & {
  current: MyCompany;
  /** Signs them in on zoonk.com, whose session isn't this address's. */
  ownZoonkUrl: string;
};

/**
 * `notFound` is one answer for a company that doesn't exist and one that has nothing to do with them. `outside`: it
 * listed them, or they wait for it.
 */
export type OpenedCompany =
  | { company: CurrentCompany; isServerNew: boolean; status: "open" }
  | { status: "notFound" | "outside" | "signedOut" };

const CompanyContext = createContext<Promise<OpenedCompany> | null>(null);

export function CompanyProvider({
  children,
  opening,
}: {
  children: React.ReactNode;
  opening: Promise<OpenedCompany>;
}) {
  return (
    <CompanyContext value={opening}>
      <PlanSheetProvider opening={opening}>
        <SheetHost>{children}</SheetHost>
      </PlanSheetProvider>
    </CompanyContext>
  );
}

/** It waits for the answer. Null outside a company. */
export function useOpenedCompany(): OpenedCompany | null {
  const opening = use(CompanyContext);
  return opening && use(opening);
}

/** Null for whoever has no place at it. */
export function useCompany(): CurrentCompany | null {
  const opened = useOpenedCompany();
  return opened?.status === "open" ? opened.company : null;
}

export function useRunsCompany(): boolean {
  const mine = useCompany()?.current;
  return mine !== undefined && runsCompany(mine);
}

/**
 * For the frame's own parts, which are known a moment before the page is. Streamed, they'd show first, and React shows
 * nothing else for 300 ms after each part it shows. So the page comes first, and they fill in once it's hydrated.
 */
export function AfterPage({
  children,
  fallback,
}: {
  children: React.ReactNode;
  fallback: React.ReactNode;
}) {
  return useIsMounted() ? <Suspense fallback={fallback}>{children}</Suspense> : fallback;
}
