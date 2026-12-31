"use client";

import { CheckIcon, CopyIcon } from "lucide-react";
import { useState } from "react";
import { useClipboard } from "../hooks/use-clipboard";

const REFUSED = "That didn’t copy. Select it instead.";

export function DocCopy({ text }: { text: string }) {
  const { copy, isCopied } = useClipboard();
  const [isRefused, setIsRefused] = useState(false);

  if (isRefused) {
    return <span role="alert">{REFUSED}</span>;
  }

  const Icon = isCopied ? CheckIcon : CopyIcon;

  return (
    <button
      aria-label={isCopied ? "Copied" : "Copy"}
      className="st-docs-copy"
      onClick={() => void copy(text).then((isDone) => setIsRefused(!isDone))}
      type="button"
    >
      <Icon aria-hidden="true" />
    </button>
  );
}
