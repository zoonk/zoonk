"use client";

import { Button } from "@zoonk/ui/components/button";
import { Textarea } from "@zoonk/ui/components/textarea";
import { useClipboard } from "@zoonk/ui/hooks/use-clipboard";
import { AppWindowIcon, CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";

/** The code shows only where the browser won't copy it, already selected. */
export function CopyCode({ code }: { code: string }) {
  const t = useExtracted();
  const { copy, isCopied } = useClipboard();
  const [isShown, setIsShown] = useState(false);

  const label = t({
    description:
      "A button that copies one line of code, which someone pastes into their own website for the lesson to play there.",
    message: "Copy code for your website",
  });

  return (
    <div className="flex flex-col gap-2">
      {isShown && (
        <Textarea
          aria-label={label}
          autoFocus
          className="font-mono text-xs"
          onFocus={(event) => event.currentTarget.select()}
          readOnly
          rows={4}
          value={code}
        />
      )}
      <Button
        icon={isCopied ? <CheckIcon aria-hidden="true" /> : <AppWindowIcon aria-hidden="true" />}
        onClick={() => void copy(code).then((isDone) => setIsShown(!isDone))}
        size="lg"
        variant="outline"
      >
        <span aria-live="polite">{isCopied ? t("Copied") : label}</span>
      </Button>
    </div>
  );
}
