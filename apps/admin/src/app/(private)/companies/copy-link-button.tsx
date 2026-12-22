"use client";

import { ROW_BUTTON_CLASS } from "@/lib/row-button-class";
import { Button } from "@zoonk/ui/components/button";
import { useClipboard } from "@zoonk/ui/hooks/use-clipboard";
import { CheckIcon, LinkIcon } from "lucide-react";

export function CopyLinkButton({ link, website }: { link: string; website: string }) {
  const { copy, isCopied } = useClipboard();

  return (
    <Button
      aria-label={isCopied ? undefined : `Copy the link to ${website}'s page`}
      className={ROW_BUTTON_CLASS}
      icon={isCopied ? <CheckIcon aria-hidden="true" /> : <LinkIcon aria-hidden="true" />}
      onClick={() => void copy(link)}
      size="sm"
      variant="outline"
    >
      <span aria-live="polite">{isCopied ? "Copied" : "Copy link"}</span>
    </Button>
  );
}
