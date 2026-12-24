"use client";

import { openPhotoAction, sayItsWrongAction, seeWhoKeepsAction } from "@/lib/actions/note-actions";
import { getFirstName } from "@/lib/first-name";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { FileButton } from "@zoonk/ui/components/file-button";
import { Label } from "@zoonk/ui/components/label";
import { Switch } from "@zoonk/ui/components/switch";
import { Textarea } from "@zoonk/ui/components/textarea";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { CameraIcon, FlagIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useId, useMemo, useState, useTransition } from "react";

const MAX_WORDS = 1000;
const MAX_PHOTO_BYTES = 20_000_000;

type Place = { company: string; givenId: string; lessonId: string };

async function sendPhoto(company: string, photo: File): Promise<string | null> {
  const place = await openPhotoAction(company, photo.name);

  if (!place) {
    return null;
  }

  const stored = await fetch(place.url, { body: photo, headers: place.headers, method: "PUT" });
  return stored.ok ? place.pathname : null;
}

/** How they do it, in words or with a photo, to whoever keeps the course. */
export function ItsWrongSheet({
  company,
  givenId,
  lessonId,
  onClose,
  stepId,
}: Place & { onClose: () => void; stepId: string | null }) {
  const t = useExtracted();
  const id = useId();
  const nameId = useId();
  const showFailed = useChangeSaveFailed();
  const noteId = useMemo(() => crypto.randomUUID(), []);
  const [keeper, setKeeper] = useState<string | null>(null);
  const [words, setWords] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [showsName, setShowsName] = useState(true);
  const [isBusy, startTransition] = useTransition();

  useEffect(() => {
    void safeAsync(() => seeWhoKeepsAction(company, givenId)).then(({ data }) =>
      setKeeper(data ?? null),
    );
  }, [company, givenId]);

  const send = () =>
    startTransition(async () => {
      const { data: sent } = await safeAsync(async () => {
        const pathname = photo ? await sendPhoto(company, photo) : undefined;

        return pathname === null
          ? null
          : sayItsWrongAction(company, {
              givenId,
              lessonId,
              noteId,
              photo: pathname,
              showsName,
              stepId: stepId ?? undefined,
              words,
            });
      });

      if (sent?.status !== "ready") {
        showFailed();
        return;
      }

      showSuccessToast(t("Sent. You’ll see the answer in Today."));
      onClose();
    });

  return (
    <Drawer onOpenChange={(open) => !open && !isBusy && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>
            <label htmlFor={id}>
              {t({
                description:
                  "Title of what somebody writes when a lesson at work teaches something in a way nobody there does it.",
                message: "How do you do it?",
              })}
            </label>
          </DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-4 pt-2">
          <Textarea
            autoFocus
            className="min-h-32"
            id={id}
            maxLength={MAX_WORDS}
            onChange={(event) => setWords(event.target.value)}
            value={words}
          />
          <FileButton
            accept="image/*"
            className="self-start"
            onChange={(event) => {
              const [file] = event.target.files ?? [];
              event.target.value = "";

              if (file && file.size <= MAX_PHOTO_BYTES) {
                setPhoto(file);
              }
            }}
          >
            <CameraIcon aria-hidden="true" />
            {photo ? photo.name : t("Photo")}
          </FileButton>
          <div className="flex items-center justify-between gap-4 pb-2">
            <Label htmlFor={nameId}>{t("With my name")}</Label>
            <Switch checked={showsName} id={nameId} onCheckedChange={setShowsName} />
          </div>
        </DrawerContent>
        <DrawerFooter>
          <EnterButton busy={isBusy} disabled={words.trim() === ""} enter="off" onClick={send}>
            {keeper
              ? t({
                  description:
                    "Sends something to a colleague. {name} is whoever keeps the course right.",
                  message: "Tell {name}",
                  values: { name: getFirstName(keeper) },
                })
              : t({ description: "Sends what somebody wrote.", message: "Send" })}
          </EnterButton>
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  );
}

/** In a lesson's menu, about the screen in view. The sheet is the page's, since the menu closes. */
function ItsWrongItem({ onOpen }: { onOpen: () => void }) {
  const t = useExtracted();

  return (
    <DropdownMenuItem onClick={onOpen}>
      <FlagIcon aria-hidden="true" />
      {t({
        description: "In a lesson's menu: what it teaches isn't how people do it at this company.",
        message: "This isn’t how we do it",
      })}
    </DropdownMenuItem>
  );
}

/** The player's own slot for it, which is told the screen in view. */
export function renderItsWrongItem(onOpen: (stepId: string) => void) {
  return function ItsWrongOnScreen({ contentId }: { contentId: string }) {
    return <ItsWrongItem onOpen={() => onOpen(contentId)} />;
  };
}
