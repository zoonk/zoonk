"use client";

import { GiveLink } from "@/components/give/give-link";
import { useChange } from "@/components/use-change";
import { makeLinkAction } from "@/lib/actions/company-actions";
import { type Offer } from "@/lib/billing";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Button } from "@zoonk/ui/components/button";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";
import { useState } from "react";

/** Nobody comes in before somebody says yes, so how many may is only a guard. */
const MOST = 200;

/** A link for a group chat, made by a press and shown once. */
export function LinkSheet({
  company,
  groupId,
  offer,
  onClose,
}: {
  company: string;
  /** The team whoever opens it joins. */
  groupId?: string;
  offer: Offer | null;
  onClose: (isMade: boolean) => void;
}) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const [path, setPath] = useState<string | null>(null);

  const make = () =>
    change(() => makeLinkAction(company, { maxPeople: MOST, ...(groupId && { groupId }) }), {
      onReady: (made) => setPath(made.path),
    });

  return (
    <Drawer onOpenChange={(open) => !open && onClose(path !== null)} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>
            {t({
              description: "Makes a link that brings people into a company, for a group chat.",
              message: "Send a link",
            })}
          </DrawerTitle>
        </SheetHeader>
        {path ? (
          <GiveLink offer={offer} path={path} />
        ) : (
          <DrawerContent className="flex flex-col gap-5 pt-2">
            <p className="text-muted-foreground text-sm">
              {t({
                description:
                  "Before somebody makes a link that brings people into a company, for a group chat.",
                message: "For your group chat. You say yes to each name before they come in.",
              })}
            </p>
            <Button busy={pending} className="w-full" onClick={make} size="lg">
              {t("Make the link")}
            </Button>
          </DrawerContent>
        )}
      </DrawerPopup>
    </Drawer>
  );
}
