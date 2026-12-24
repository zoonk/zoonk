"use client";

import { Button } from "@zoonk/ui/components/button";
import { PrinterIcon } from "lucide-react";
import { useExtracted } from "next-intl";

export function PrintButton() {
  const t = useExtracted();

  return (
    <Button onClick={() => globalThis.print()}>
      <PrinterIcon aria-hidden="true" data-icon="inline-start" />
      {t("Print")}
    </Button>
  );
}
