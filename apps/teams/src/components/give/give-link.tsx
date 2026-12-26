"use client";

import { useMoney } from "@/components/billing/use-money";
import { type Offer } from "@/lib/billing";
import { Button } from "@zoonk/ui/components/button";
import { DrawerContent } from "@zoonk/ui/components/drawer";
import { Input } from "@zoonk/ui/components/input";
import { useClipboard } from "@zoonk/ui/hooks/use-clipboard";
import { CheckIcon, CopyIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** It's shown once, since only its mark is kept. */
export function GiveLink({ offer, path }: { offer: Offer | null; path: string }) {
  const t = useExtracted();
  const money = useMoney(offer?.currency ?? "usd");
  const { copy, isCopied } = useClipboard();
  const link = new URL(path, globalThis.location.origin).toString();
  const Icon = isCopied ? CheckIcon : CopyIcon;

  return (
    <DrawerContent className="flex flex-col gap-4 pt-2">
      <Input
        aria-label={t({ description: "A field with a link to share.", message: "Link" })}
        className="font-mono"
        onFocus={(event) => event.target.select()}
        readOnly
        value={link}
      />
      <div className="text-muted-foreground flex flex-col gap-2 text-sm">
        <p>
          {t({
            description:
              "Under a link that brings people into a company, for a group chat. Whoever made it is told each name first.",
            message: "It works for 7 days. You say yes to each name before they come in.",
          })}
        </p>
        {offer && !offer.isContract && (
          <p>
            {t("{price} for each person, each month", {
              price: money(offer.cardCents ?? offer.personCents),
            })}
          </p>
        )}
      </div>
      <Button className="w-full" onClick={() => void copy(link)} size="lg">
        <Icon aria-hidden="true" data-icon="inline-start" />
        {isCopied ? t("Copied") : t("Copy link")}
      </Button>
    </DrawerContent>
  );
}
