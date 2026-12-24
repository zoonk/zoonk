"use client";

import { type getAnswerFilePath } from "@/lib/school-paths";
import { PaperclipIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** A paper a family sent back. Whoever may not open it sees that it came. */
export function TheirFile({ href }: { href: ReturnType<typeof getAnswerFilePath> | null }) {
  const t = useExtracted();

  const shown = (
    <>
      <PaperclipIcon aria-hidden="true" className="size-4" />
      {t("Their file")}
    </>
  );

  return href ? (
    <a
      className="hit-area flex w-fit items-center gap-2"
      href={href}
      rel="noreferrer"
      target="_blank"
    >
      {shown}
    </a>
  ) : (
    <span className="flex items-center gap-2">{shown}</span>
  );
}
