"use client";

import { PrintSheet } from "@/components/marks/print-sheet";
import { CLASSES_A_FILE } from "@zoonk/core/schools/diary/classes-a-file";
import { Button } from "@zoonk/ui/components/button";
import { PrinterIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";

/** Prints what's on the page, or the diaries of every class for whoever prints them all. */
export function DiaryPrint({
  allClassIds,
  className,
  termKey,
}: {
  allClassIds: readonly string[];
  className: string;
  /** Empty for the whole year. */
  termKey: string;
}) {
  const t = useExtracted();
  const [isPicking, setIsPicking] = useState(false);
  const hasOthers = allClassIds.length > 1;

  return (
    <>
      <Button
        aria-haspopup={hasOthers ? "dialog" : undefined}
        onClick={() => (hasOthers ? setIsPicking(true) : globalThis.print())}
        size="bar"
        variant="outline"
      >
        <PrinterIcon aria-hidden="true" data-icon="inline-start" />
        {t({ description: "[button] Prints what's on the page.", message: "Print" })}
      </Button>
      {isPicking && (
        <PrintSheet
          choices={[
            { classIds: null, label: className },
            { classIds: allClassIds, label: t("Whole school") },
          ]}
          classesAFile={CLASSES_A_FILE}
          onClose={() => setIsPicking(false)}
          path="/api/diaries"
          termKey={termKey}
        />
      )}
    </>
  );
}
