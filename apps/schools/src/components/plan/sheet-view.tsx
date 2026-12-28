"use client";

import { type PlanContent } from "@zoonk/core/schools/library/plan-content";
import { PrintArea } from "@zoonk/print/print-area";
import { Button } from "@zoonk/ui/components/button";
import { PrinterIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { InLanguage } from "../app/in-language";
import { SheetPages } from "./sheet-pages";

/** The students' page and its answers, shown as the paper they are. */
export function SheetView({
  content,
  ...pages
}: Omit<React.ComponentProps<typeof SheetPages>, "content"> & { content: PlanContent }) {
  return (
    <div className="bg-muted/60 rounded-2xl p-3 sm:p-8">
      <PrintArea onScreen="paper">
        <InLanguage language={pages.language}>
          <SheetPages content={content} {...pages} />
        </InLanguage>
      </PrintArea>
    </div>
  );
}

/** What the page shows is what comes out. */
export function PrintPage() {
  const t = useExtracted();

  return (
    <Button onClick={() => globalThis.print()} size="lg" variant="outline">
      <PrinterIcon aria-hidden="true" data-icon="inline-start" />
      {t({ description: "Prints this page.", message: "Print" })}
    </Button>
  );
}
