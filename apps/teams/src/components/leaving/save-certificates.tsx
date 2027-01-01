"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";

function save() {
  globalThis.print();
}

/** Opens the browser's own way to save the page, which is only the certificates once it's printed. */
export function SaveCertificates({ count, isMain = false }: { count: number; isMain?: boolean }) {
  const t = useExtracted();

  const words = t({
    description:
      "A button. Saves the certificates of somebody who leaves a company as one file. The company can delete its copies once they left.",
    message: "{count, plural, one {Save your certificate} other {Save your certificates}}",
    values: { count },
  });

  return isMain ? (
    <EnterButton onClick={save} size="lg">
      {words}
    </EnterButton>
  ) : (
    <Button onClick={save} size="sm" variant="outline">
      {words}
    </Button>
  );
}
