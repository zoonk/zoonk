"use client";

import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, CopyIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useCopy } from "../_utils/use-copy";

export function CopyCode({ className, code }: { className?: string; code: string }) {
  const t = useExtracted();
  const { copy, isCopied } = useCopy();

  const label = isCopied
    ? t({
        description: "The button on a block of program code, right after it copied the code.",
        message: "Copied",
      })
    : t({
        description: "The button on a block of program code, which copies the code.",
        message: "Copy",
      });

  return (
    <Button
      aria-label={label}
      className={cn("text-muted-foreground", className)}
      data-slot="copy-code"
      onClick={() => void copy(code)}
      size="icon-sm"
      variant="ghost"
    >
      {isCopied ? <CheckIcon aria-hidden="true" /> : <CopyIcon aria-hidden="true" />}
    </Button>
  );
}
