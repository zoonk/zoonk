"use client";

import { useClipboard } from "@zoonk/ui/hooks/use-clipboard";
import { CheckIcon, CopyIcon } from "lucide-react";

export function CopyCode({ code }: { code: string }) {
  const { copy, isCopied } = useClipboard();
  const Icon = isCopied ? CheckIcon : CopyIcon;

  return (
    <div className="brands-code">
      <pre>
        <code>{code}</code>
      </pre>
      <button
        aria-label={isCopied ? "Copied" : "Copy"}
        onClick={() => void copy(code)}
        type="button"
      >
        <Icon aria-hidden="true" />
      </button>
    </div>
  );
}
