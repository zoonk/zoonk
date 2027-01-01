"use client";

import { ROW_BUTTON_CLASS } from "@/lib/row-button-class";
import { Button } from "@zoonk/ui/components/button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { useClipboard } from "@zoonk/ui/hooks/use-clipboard";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, LinkIcon } from "lucide-react";

/** `name` says whose page it is to a screen reader, where a list has one button a row. */
export function CopyLinkButton({
  link,
  name,
  size = "sm",
}: {
  link: string;
  name: string;
  size?: "bar" | "sm";
}) {
  const { copy, isCopied } = useClipboard();

  const copyLink = async () => {
    if (!(await copy(link))) {
      showErrorToast("We couldn’t copy the link.");
    }
  };

  return (
    <Button
      aria-label={isCopied ? undefined : `Copy link to ${name}'s page`}
      className={cn("shrink-0", size === "sm" && ROW_BUTTON_CLASS)}
      icon={isCopied ? <CheckIcon aria-hidden="true" /> : <LinkIcon aria-hidden="true" />}
      onClick={() => void copyLink()}
      size={size}
      variant="outline"
    >
      <span aria-live="polite">{isCopied ? "Copied" : "Copy link"}</span>
    </Button>
  );
}
