"use client";

import { useClipboard } from "@zoonk/ui/hooks/use-clipboard";
import { CheckIcon, CopyIcon } from "lucide-react";
import { useState } from "react";

const REFUSED = "That didn’t copy. Select it instead.";

export function CopyButton({ text }: { text: string }) {
  const { copy, isCopied } = useClipboard();
  const [isRefused, setIsRefused] = useState(false);

  if (isRefused) {
    return <span role="alert">{REFUSED}</span>;
  }

  const Icon = isCopied ? CheckIcon : CopyIcon;

  return (
    <button
      aria-label={isCopied ? "Copied" : "Copy"}
      className="brands-copy"
      onClick={() => void copy(text).then((isDone) => setIsRefused(!isDone))}
      type="button"
    >
      <Icon aria-hidden="true" />
    </button>
  );
}
