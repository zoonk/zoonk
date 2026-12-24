"use client";

import { Button } from "@zoonk/ui/components/button";
import { DrawerContent } from "@zoonk/ui/components/drawer";
import { Input } from "@zoonk/ui/components/input";
import { useClipboard } from "@zoonk/ui/hooks/use-clipboard";
import { CheckIcon, CopyIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** A link for a group chat. It's shown once, since only its mark is kept. */
export function GiveLink({ path }: { path: string }) {
  const t = useExtracted();
  const { copy, isCopied } = useClipboard();
  const link = new URL(path, globalThis.location.origin).toString();
  const Icon = isCopied ? CheckIcon : CopyIcon;

  return (
    <DrawerContent className="flex flex-col gap-4">
      <Input
        aria-label={t({ description: "A field with a link to share.", message: "Link" })}
        className="font-mono"
        onFocus={(event) => event.target.select()}
        readOnly
        value={link}
      />
      <p className="text-muted-foreground text-sm">
        {t({
          description:
            "Under a link that brings people into a company, for a group chat. Whoever made it is told each name first.",
          message: "It works for 7 days. You say yes to each name before they come in.",
        })}
      </p>
      <Button className="w-full" onClick={() => void copy(link)} size="lg">
        <Icon aria-hidden="true" data-icon="inline-start" />
        {isCopied ? t("Copied") : t("Copy link")}
      </Button>
    </DrawerContent>
  );
}
