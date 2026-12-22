"use client";

import { requestProtectedAction } from "@/lib/dashboard/settings-actions";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { DownloadIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useProtectedAction } from "./use-protected-action";

/** Exporting is approved on zoonk.com with a passkey, which comes back here with the file. */
export function ExportPeople({ file }: { file?: string }) {
  const t = useExtracted();
  const { ask, pending } = useProtectedAction();

  if (file) {
    return (
      <a
        className={buttonVariants({ size: "bar" })}
        download
        href={`/api/dashboard/people?${new URLSearchParams({ file })}`}
      >
        <DownloadIcon aria-hidden="true" data-icon="inline-start" />
        {t("Download")}
      </a>
    );
  }

  return (
    <Button
      busy={pending}
      onClick={() => ask(() => requestProtectedAction({ input: {}, kind: "exportPeople" }))}
      size="bar"
      variant="outline"
    >
      {t("Export")}
    </Button>
  );
}
