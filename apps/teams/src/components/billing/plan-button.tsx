"use client";

import { useRunsCompany } from "@/components/app/company-context";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useTransition } from "react";
import { usePlanSheet } from "./plan-sheet-context";

/** Stands where a main action goes while only a plan is missing for it. Somebody who can't start one can't press it. */
export function PlanButton({ children }: { children: React.ReactNode }) {
  const canStart = useRunsCompany();
  const openPlan = usePlanSheet();
  const { refresh } = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <EnterButton
      busy={pending}
      disabled={!canStart}
      onClick={() =>
        startTransition(async () => {
          // Somebody else started it since this page was drawn.
          if (!(await openPlan().catch(() => false))) {
            refresh();
          }
        })
      }
    >
      {children}
    </EnterButton>
  );
}

/** A page whose one action waits for a plan, with why over it. */
export function PlanBar({ children, note }: { children: React.ReactNode; note: string }) {
  return (
    <BottomBar note={note}>
      <BottomBarActions>
        <PlanButton>{children}</PlanButton>
      </BottomBarActions>
    </BottomBar>
  );
}
