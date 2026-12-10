"use client";

import { type MindMapImage } from "@zoonk/core/mind-maps/mind-map-contract";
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
import { CheckIcon, CopyIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { SheetHeader } from "../_components/sheet-header";
import { toMindMapSrc } from "./_utils/mind-map-urls";

/**
 * A private map's link: who can open it, and that the material it came from isn't part of it.
 * Stopping turns the link off for everyone who has it.
 */
export function MindMapShareSheet({
  image,
  onOpenChange,
  onStop,
  open,
  stopping,
  title,
  url,
}: {
  image: Pick<MindMapImage, "thumbnailUrl"> | null;
  onOpenChange: (open: boolean) => void;
  onStop: () => void;
  open: boolean;
  stopping: boolean;
  title: string;
  url: string | null;
}) {
  const t = useExtracted();
  const { copy, isCopied } = useClipboard();

  return (
    <Drawer onOpenChange={onOpenChange} open={open}>
      <DrawerPopup data-slot="mind-map-share">
        <SheetHeader>
          <DrawerTitle>{t("Share this map")}</DrawerTitle>
        </SheetHeader>

        <DrawerContent className="flex flex-col gap-4 pt-2">
          <div className="flex items-center gap-3">
            {image && (
              // oxlint-disable-next-line next/no-img-element -- @zoonk/learn doesn't depend on next/image; thumbnails are stored, optimized webp files.
              <img
                alt=""
                className="outline-border bg-card size-16 shrink-0 rounded-lg object-cover outline -outline-offset-1"
                decoding="async"
                height={64}
                src={toMindMapSrc(image.thumbnailUrl)}
                width={64}
              />
            )}
            <p className="min-w-0 font-medium text-balance">{title}</p>
          </div>

          <DrawerDescription>
            {t("Anyone with the link can see this map. Your file stays private.")}
          </DrawerDescription>

          {url && (
            <p className="text-muted-foreground truncate font-mono text-xs" dir="ltr">
              {url}
            </p>
          )}
        </DrawerContent>

        <DrawerFooter>
          <Button
            disabled={!url}
            icon={isCopied ? <CheckIcon aria-hidden="true" /> : <CopyIcon aria-hidden="true" />}
            onClick={() => url && void copy(url).catch(() => null)}
            size="lg"
          >
            <span aria-live="polite">{isCopied ? t("Copied") : t("Copy link")}</span>
          </Button>
          <Button busy={stopping} onClick={onStop} size="lg" variant="outline">
            {t("Stop sharing")}
          </Button>
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  );
}
