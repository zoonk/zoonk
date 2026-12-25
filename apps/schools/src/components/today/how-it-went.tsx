"use client";

import { type TodayMeeting } from "@zoonk/core/schools/day/list-today";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { ChangeSaveError } from "@zoonk/learn/_components/save-error";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
} from "@zoonk/ui/components/drawer";
import { Textarea } from "@zoonk/ui/components/textarea";
import { Toggle } from "@zoonk/ui/components/toggle";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { PickPhotos } from "../board-photos/photo-tiles";
import { useBoardPhotos } from "../board-photos/use-board-photos";
import { sayHowItWentAction } from "./how-it-went-action";

const MAX_NOTE = 1000;

/** One line for the class diary, in the last minutes of the class. */
export function HowItWent({
  meeting,
  onSaved,
  takesPhotos,
}: {
  meeting: TodayMeeting;
  onSaved: () => void;
  /** Somebody who was away would see what was on the board. */
  takesPhotos: boolean;
}) {
  const t = useExtracted();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<"skipped" | "started" | "taught">("taught");
  const [note, setNote] = useState("");
  const [failed, setFailed] = useState(false);
  const [isSaving, startSaving] = useTransition();
  const board = useBoardPhotos();
  const { classSubjectId, day, sessionSlot } = meeting;
  const hasBoard = takesPhotos && state !== "skipped";

  const save = () => {
    startSaving(async () => {
      setFailed(false);

      // Saying how it went takes the class off the page, so its photos go first.
      const { data: saved } = await safeAsync(
        async () =>
          (!hasBoard || (await board.send(meeting))) &&
          sayHowItWentAction({
            classSubjectId: classSubjectId ?? "",
            day,
            isFinished: state === "taught",
            note,
            slot: sessionSlot,
            state: state === "skipped" ? state : "taught",
          }),
      );

      setFailed(!saved);

      if (saved) {
        setOpen(false);
        onSaved();
      }
    });
  };

  return (
    <Drawer onOpenChange={setOpen} open={open}>
      <DrawerTrigger render={<Button size="lg" />}>{t("How did it go?")}</DrawerTrigger>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{meeting.className}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-5 pt-3">
          <div className="flex flex-wrap gap-2">
            <Toggle
              onPressedChange={() => setState("taught")}
              pressed={state === "taught"}
              size="lg"
              variant="outline"
            >
              {t("We had class")}
            </Toggle>
            {meeting.plans.length > 0 && (
              <Toggle
                onPressedChange={() => setState("started")}
                pressed={state === "started"}
                size="lg"
                variant="outline"
              >
                {t({
                  description: "The class happened and there's more of its topic to teach.",
                  message: "We didn’t finish",
                })}
              </Toggle>
            )}
            <Toggle
              onPressedChange={() => setState("skipped")}
              pressed={state === "skipped"}
              size="lg"
              variant="outline"
            >
              {t("No class today")}
            </Toggle>
          </div>
          <Textarea
            aria-label={t("For next class")}
            maxLength={MAX_NOTE}
            onChange={(event) => setNote(event.target.value)}
            placeholder={t("For next class")}
            value={note}
          />
          {hasBoard && <PickPhotos board={board} isSending={isSaving} />}
          {failed && <ChangeSaveError />}
        </DrawerContent>
        <DrawerFooter>
          <EnterButton busy={isSaving} className="w-full" onClick={save} size="lg">
            {t("Save")}
          </EnterButton>
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  );
}
