"use client";

import { useSentenceSpace } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";
import { ActivityTextAlternative } from "../_components/activity-canvas";
import { useReadoutSentences } from "../_components/activity-output-readouts";

export function FormulaModelDescription({
  axis,
  drawing,
  compared,
  events,
  output,
  readouts,
}: {
  axis: string;
  drawing?: string;
  compared: { x: string; y: string } | null;
  events: string | null;
  output: string;
  readouts: Parameters<ReturnType<typeof useReadoutSentences>>[0];
}) {
  const t = useExtracted();
  const readoutSentences = useReadoutSentences();
  const space = useSentenceSpace();

  function eventsText() {
    if (events === null) {
      return null;
    }

    return events.length > 0
      ? t("What ifs switched on: {events}.", { events })
      : t("No what ifs switched on.");
  }

  return (
    <ActivityTextAlternative>
      {drawing ??
        t("Sliders and a chart of {output} across {variable}.", { output, variable: axis })}
      {space}
      {eventsText()}
      {space}
      {readoutSentences(readouts)}
      {space}
      {compared &&
        t("For comparison, at {input} it’s {value}.", { input: compared.x, value: compared.y })}
    </ActivityTextAlternative>
  );
}
