"use client";

import { useMoney } from "@/components/billing/use-money";
import { useShare } from "@/components/people/use-share";
import { type Offer } from "@/lib/billing";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { Button } from "@zoonk/ui/components/button";
import { DrawerContent, DrawerFooter } from "@zoonk/ui/components/drawer";
import { CopyIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type NamedThing } from "./giving";
import { useChatMessage } from "./use-chat-message";

/** It's shown once, since only its mark is kept. */
export function GiveLink({
  offer,
  path,
  what,
}: {
  offer: Offer | null;
  path: string;
  /** What they get as they come in. Left out, the link only brings them. */
  what?: NamedThing;
}) {
  const t = useExtracted();
  const money = useMoney(offer?.currency ?? "usd");
  const words = useChatMessage(what, new URL(path, globalThis.location.origin).href);
  const { copy, send } = useShare(words);

  return (
    <>
      <DrawerContent className="flex flex-col gap-4 pt-2">
        <p className="bg-muted rounded-xl p-4 leading-7 wrap-anywhere select-all">{words}</p>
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
      </DrawerContent>
      <DrawerFooter>
        <Button icon={<CopyIcon aria-hidden="true" />} onClick={copy} size="lg" variant="outline">
          {t("Copy")}
        </Button>
        <EnterButton onClick={send} size="lg">
          {t({
            description:
              "A button. Opens a phone's own list of chats, to send a message that's already written.",
            message: "Send it to the group",
          })}
        </EnterButton>
      </DrawerFooter>
    </>
  );
}
