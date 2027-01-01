"use client";

import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, CopyIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useCopy } from "../_utils/use-copy";

export function CopyCode({
  className,
  code,
  isPart = false,
}: {
  className?: string;
  code: string;
  /** Only the marked lines of a file. */
  isPart?: boolean;
}) {
  const t = useExtracted();
  const { copy, isCopied } = useCopy();

  const copies = isPart
    ? t({
        description:
          "The button on the marked lines of a file of program code, which copies only those.",
        message: "Copy these lines",
      })
    : t({
        description: "The button on a block of program code, which copies the code.",
        message: "Copy",
      });

  const label = isCopied
    ? t({
        description: "The button on a block of program code, right after it copied the code.",
        message: "Copied",
      })
    : copies;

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

/** In words on a file with marked lines, so nobody guesses whether it copies those or all of it. */
export function CopyWholeCode({ code, isFile }: { code: string; isFile: boolean }) {
  const t = useExtracted();
  const { copy, isCopied } = useCopy();

  const copies = isFile
    ? t({
        description:
          "The button over a file of program code, which copies all of it, its folded lines included.",
        message: "Copy file",
      })
    : t({
        description:
          "The button over program code that is in no file. Some of its lines are marked, and it copies all of them.",
        message: "Copy all",
      });

  return (
    <Button
      className="text-muted-foreground shrink-0 font-sans"
      data-slot="copy-all-code"
      onClick={() => void copy(code)}
      size="sm"
      variant="ghost"
    >
      {isCopied
        ? t({
            description: "The button on a block of program code, right after it copied the code.",
            message: "Copied",
          })
        : copies}
    </Button>
  );
}
