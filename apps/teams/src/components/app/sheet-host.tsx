"use client";

import { usePathname } from "next/navigation";
import { createContext, use, useCallback, useState } from "react";

type Shown = { id: number; sheet: React.ReactNode };

type ShowSheet = (sheet: React.ReactNode) => void;

const SheetHostContext = createContext<ShowSheet | null>(null);

/**
 * Keeps a sheet over the pages, since what somebody does in one can take its button off the page: a course given for
 * the first time has no "Give it to…" anymore, and the sheet that has its link would go with it.
 */
export function SheetHost({ children }: { children: React.ReactNode }) {
  const [shown, setShown] = useState<Shown | null>(null);

  const show = useCallback(
    (sheet: React.ReactNode) => setShown((before) => ({ id: (before?.id ?? 0) + 1, sheet })),
    [],
  );

  return (
    <SheetHostContext value={show}>
      {children}
      {shown && <OnThisPage key={shown.id}>{shown.sheet}</OnThisPage>}
    </SheetHostContext>
  );
}

/** Another page is about something else, so a sheet goes with the one it was opened on. */
function OnThisPage({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [openedOn, setOpenedOn] = useState(path);
  const [isLeft, setIsLeft] = useState(false);

  if (path !== openedOn) {
    setOpenedOn(path);
    setIsLeft(true);
  }

  return !isLeft && children;
}

/** The sheet closes by itself, and the next one shown takes its place. */
export function useSheetHost(): ShowSheet {
  const show = use(SheetHostContext);

  if (!show) {
    throw new Error("A sheet that stays over the pages opens inside a company.");
  }

  return show;
}
