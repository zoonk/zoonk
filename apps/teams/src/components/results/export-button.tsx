"use client";

import { useCompany } from "@/components/app/company-context";
import { getFilePath } from "@/lib/file-paths";
import { buttonVariants } from "@zoonk/ui/components/button";
import { DownloadIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** Who, what and when, in one plain table. */
export function ExportButton() {
  const t = useExtracted();
  const open = useCompany();

  return open ? (
    <a
      className={buttonVariants({ size: "sm", variant: "outline" })}
      download
      href={getFilePath(open.current.address, "training")}
    >
      <DownloadIcon aria-hidden="true" data-icon="inline-start" />
      {t({ description: "A button. Downloads a table.", message: "Export" })}
    </a>
  ) : null;
}
