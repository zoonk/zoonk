"use client";

import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { PersonPhoto } from "@zoonk/ui/patterns/person-page/person-photo";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useRef, useState, useTransition } from "react";
import { useOwnPage } from "./own-page-context";
import {
  PICTURE_TYPES,
  type PictureOutcome,
  removePicture,
  sendPicture,
} from "./page-picture-request";
import { showPageAgainAction } from "./show-page-again-action";
import { SwitchRow } from "./switch-row";
import { useShowPictureOutcome } from "./use-picture-outcome";
import { useShowPhoto } from "./use-show-photo";

const PHOTO_PATH = "/v1/me/page/photo";

/** One's photo, as big as it takes to judge it: already upright and cut to its face. */
export function PhotoSheet({ onClose }: { onClose: () => void }) {
  const t = useExtracted();
  const showOutcome = useShowPictureOutcome();
  const showPhoto = useShowPhoto();
  const { page } = useOwnPage();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"change" | "remove" | null>(null);
  const [isPending, startTransition] = useTransition();
  const hasPhoto = page.photoState !== "needsUpload";

  const run = (kind: "change" | "remove", send: () => Promise<PictureOutcome>) => {
    setBusy(kind);

    startTransition(async () => {
      const { data } = await safeAsync(() => send());
      const outcome = data ?? "failed";
      showOutcome(outcome);

      if (outcome === "saved") {
        await safeAsync(() => showPageAgainAction());
      }
    });
  };

  return (
    <Drawer onOpenChange={(open) => !open && !isPending && onClose()} open>
      <DrawerPopup initialFocus={false}>
        <SheetHeader>
          <DrawerTitle>
            {t({ description: "Over somebody's own photo for their page.", message: "Your photo" })}
          </DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-6 pt-2">
          <PersonPhoto
            className="size-56 self-center"
            name={page.name}
            photo={hasPhoto ? page.photoUrl : null}
          />
          {hasPhoto && (
            <SwitchRow
              isOn={page.photoState === "shown"}
              label={t({
                description: "A switch: whether others see this on somebody's page.",
                message: "On your page",
              })}
              onChange={showPhoto}
            />
          )}
        </DrawerContent>
        <DrawerFooter>
          {hasPhoto && (
            <Button
              busy={isPending && busy === "remove"}
              disabled={isPending && busy === "change"}
              onClick={() => run("remove", () => removePicture(PHOTO_PATH))}
              size="lg"
              variant="outline"
            >
              {t({
                description: "[page-content] Takes something off somebody's own page.",
                id: "removePageContent",
                message: "Remove",
              })}
            </Button>
          )}
          <Button
            busy={isPending && busy === "change"}
            disabled={isPending && busy === "remove"}
            onClick={() => input.current?.click()}
            size="lg"
          >
            {hasPhoto
              ? t({ description: "Chooses another picture.", message: "Change" })
              : t({ description: "Opens the pictures on the device.", message: "Choose a photo" })}
          </Button>
          <input
            accept={PICTURE_TYPES}
            aria-label={t({
              description: "Opens the pictures on the device.",
              message: "Choose a photo",
            })}
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";

              if (file) {
                run("change", () => sendPicture({ file, path: PHOTO_PATH }));
              }
            }}
            ref={input}
            type="file"
          />
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  );
}
