"use client";

import { useExtracted } from "next-intl";
import { useRef, useState } from "react";
import { OpenNextStep } from "../open-next-step";
import { SessionHeader } from "../session-header";
import { DayEnd } from "./day-end";
import { DayStopped } from "./day-stopped";
import { useSessionSummary } from "./summary-context";

export function SummarySteps() {
  const t = useExtracted();
  const { actions, exitHref, stopped, summary } = useSessionSummary();

  if (!stopped && !summary.finished) {
    return (
      <OpenNextStep
        exitHref={exitHref}
        header={<SessionHeader exitHref={exitHref} />}
        openNextStep={async () => {
          actions.refresh();
          return true;
        }}
        status={t("Getting it ready…")}
      />
    );
  }

  return <SummaryVisit />;
}

function SummaryVisit() {
  const t = useExtracted();
  const { actions, exitHref, stopped } = useSessionSummary();
  const visitId = useRef<string | null>(null);
  const [firstVisit, setFirstVisit] = useState<boolean | null>(null);

  if (firstVisit !== null) {
    return stopped ? <DayStopped /> : <DayEnd firstVisit={firstVisit} />;
  }

  return (
    <OpenNextStep
      exitHref={exitHref}
      header={<SessionHeader exitHref={exitHref} />}
      openNextStep={async () => {
        visitId.current ??= crypto.randomUUID();
        const result = await actions.visit(visitId.current);

        if (result === null) {
          return false;
        }

        if (result !== "left") {
          setFirstVisit(result);
        }

        return true;
      }}
      status={t("Getting it ready…")}
    />
  );
}
