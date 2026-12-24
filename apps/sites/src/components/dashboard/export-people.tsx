"use client";

import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { DownloadIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useBrandAction } from "./use-brand-action";

/** Exporting is approved on zoonk.com with a passkey, which comes back here with the file. */
export function ExportPeople({ file }: { file?: string }) {
  const t = useExtracted();
  const { pending, run } = useBrandAction();

  if (file) {
    return (
      <a
        className={buttonVariants()}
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
      onClick={() => run({ input: {}, kind: "exportPeople" })}
      variant="outline"
    >
      {t("Export")}
    </Button>
  );
}
