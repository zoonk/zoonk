"use client";

import { Button } from "@zoonk/ui/components/button";
import { useClipboard } from "@zoonk/ui/hooks/use-clipboard";
import { CheckIcon, CopyIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** Copies one value someone has to paste elsewhere; `label` names it. */
export function CopyButton({ label, value }: { label: string; value: string }) {
  const t = useExtracted();
  const { copy, isCopied } = useClipboard();
  const Icon = isCopied ? CheckIcon : CopyIcon;

  return (
    <Button
      aria-label={isCopied ? t("Copied") : t("Copy {what}", { what: label })}
      onClick={() => void copy(value)}
      size="icon-sm"
      variant="ghost"
    >
      <Icon aria-hidden="true" className="text-muted-foreground" />
    </Button>
  );
}
