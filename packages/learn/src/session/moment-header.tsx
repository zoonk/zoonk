"use client";

import { useExtracted } from "next-intl";
import { useEffect, useRef } from "react";
import { EnterButton } from "../_components/enter-button";
import { STEP_TITLE_SLOT, StepDetail, StepHeader } from "../_components/step-card";
import { focusWhenLost, isFocusLost } from "../_utils/is-focus-lost";

export function MomentHeader({
  children,
  detail,
  isAlert = false,
  title,
}: {
  children?: React.ReactNode;
  detail?: React.ReactNode;
  /** The title says what failed, so a screen reader reads it out as it shows. */
  isAlert?: boolean;
  title: React.ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (isFocusLost(document.activeElement)) {
      heading.current?.focus({ preventScroll: true });
    }
  }, []);

  return (
    <div className="flex flex-col items-start gap-6" data-slot="moment-header" role="status">
      <StepHeader role={isAlert ? "alert" : undefined}>
        <h2
          className="text-title outline-none"
          data-slot={STEP_TITLE_SLOT}
          ref={heading}
          tabIndex={-1}
        >
          {title}
        </h2>
        {detail && <StepDetail>{detail}</StepDetail>}
      </StepHeader>

      {children}
    </div>
  );
}

export function MomentSaving() {
  const t = useExtracted();

  return <p className="text-muted-foreground shimmer text-sm">{t("Saving your progress…")}</p>;
}

/** Holds a moment's title place until the server confirms it: "done" can still turn out not to be. */
export function MomentSavingTitle() {
  const t = useExtracted();

  return <span className="text-muted-foreground shimmer">{t("Saving your progress…")}</span>;
}

export function PendingMainAction({ children }: { children: React.ReactNode }) {
  return (
    <EnterButton busy enter="host" ref={focusWhenLost}>
      {children}
    </EnterButton>
  );
}
