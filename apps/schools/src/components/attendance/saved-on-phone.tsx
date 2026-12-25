"use client";

import { CloudOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** True only while something is on this phone and nowhere else. */
export function SavedOnPhone() {
  const t = useExtracted();

  return (
    <p
      className="bg-muted flex h-9 w-fit items-center gap-2.5 rounded-lg px-3 text-sm font-medium"
      role="status"
    >
      <CloudOffIcon aria-hidden="true" className="size-4 shrink-0" />
      {t("Saved on this device")}
    </p>
  );
}
