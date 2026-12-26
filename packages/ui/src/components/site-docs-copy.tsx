"use client";

import { CheckIcon, CopyIcon } from "lucide-react";
import { useClipboard } from "../hooks/use-clipboard";

export function DocCopy({ text }: { text: string }) {
  const { copy, isCopied } = useClipboard();
  const Icon = isCopied ? CheckIcon : CopyIcon;

  return (
    <button
      aria-label={isCopied ? "Copied" : "Copy"}
      className="st-docs-copy"
      onClick={() => void copy(text)}
      type="button"
    >
      <Icon aria-hidden="true" />
    </button>
  );
}
