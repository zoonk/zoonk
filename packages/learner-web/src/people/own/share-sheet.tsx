"use client";

import { type OwnShare } from "@zoonk/core/people/share/contract";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useShareLink } from "@zoonk/learn/_utils/use-share-link";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { useClipboard } from "@zoonk/ui/hooks/use-clipboard";
import { PersonPhoto } from "@zoonk/ui/patterns/person-page/person-photo";
import { ScanCode } from "@zoonk/ui/patterns/person-page/scan-code";
import { CheckIcon, CopyIcon, ShareIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { PersonHeadline } from "../person-headline";
import { useOwnPage } from "./own-page-context";

/** Held up to someone's phone: a card whose biggest thing is the code. */
export function ShareSheet({ onClose, share }: { onClose: () => void; share: OwnShare }) {
  const t = useExtracted();
  const { page } = useOwnPage();
  const { copy, isCopied } = useClipboard();
  const openShare = useShareLink();
  const { address, code } = share;

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup className="max-h-[92dvh] sm:max-w-sm" initialFocus={false}>
        <SheetHeader>
          <DrawerTitle className="text-xl">{page.name}</DrawerTitle>
          {page.now && (
            <DrawerDescription>
              <PersonHeadline hasLink={false} now={page.now} />
            </DrawerDescription>
          )}
        </SheetHeader>
        <DrawerContent className="flex flex-col items-center gap-3 pt-2 pb-2">
          <ScanCode
            className="aspect-square w-full max-w-80 rounded-2xl sm:max-w-none"
            label={t({
              description: "Read by screen readers for a code that opens an address when scanned.",
              message: "Code for {address}",
              values: { address: address.label },
            })}
            rows={code}
          >
            <PersonPhoto
              className="size-[17%] bg-[#f1f1f0] text-[#55555a] after:border-black/10"
              name={page.name}
              photo={page.photoState === "shown" ? page.photoUrl : null}
            />
          </ScanCode>
          <span className="max-w-full text-base font-semibold tracking-tight wrap-anywhere">
            {address.label}
          </span>
        </DrawerContent>
        <DrawerFooter>
          <Button
            icon={isCopied ? <CheckIcon aria-hidden="true" /> : <CopyIcon aria-hidden="true" />}
            onClick={() => void copy(address.url)}
            size="lg"
            variant="outline"
          >
            <span aria-live="polite">{isCopied ? t("Copied") : t("Copy")}</span>
          </Button>
          <Button
            icon={<ShareIcon aria-hidden="true" />}
            onClick={() => void openShare({ title: page.name, url: address.url })}
            size="lg"
          >
            {t("Share")}
          </Button>
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  );
}
