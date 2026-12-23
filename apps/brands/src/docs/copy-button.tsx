"use client";

import { useClipboard } from "@zoonk/ui/hooks/use-clipboard";
import { CheckIcon, CopyIcon } from "lucide-react";

export function CopyButton({ text }: { text: string }) {
  const { copy, isCopied } = useClipboard();
  const Icon = isCopied ? CheckIcon : CopyIcon;

  return (
    <button
      aria-label={isCopied ? "Copied" : "Copy"}
      className="brands-copy"
      onClick={() => void copy(text)}
      type="button"
    >
      <Icon aria-hidden="true" />
    </button>
  );
}
