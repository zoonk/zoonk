"use client";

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
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { PickPhotos } from "../board-photos/photo-tiles";
import { ON_COVER_CLASS } from "../look/school-cover";
import { type useFinish } from "./use-finish";

const MAX_NOTE = 1000;

type Asked = {
  finish: ReturnType<typeof useFinish>;
  /** One with nothing planned has nothing to finish. */
  isPlanned: boolean;
};

/** What's asked at the end of a class. */
export function useFinishTitle() {
  const t = useExtracted();

  return ({ className, isPlanned }: Pick<Asked, "isPlanned"> & { className: string }) =>
    isPlanned
      ? t({
          description: "Asked to a teacher at the end of a class, about what was planned for it.",
          message: "Did you finish?",
        })
      : t({
          description: "Asked to a teacher at the end of a class that had nothing planned.",
          message: "Did {className} have class?",
          values: { className },
        });
}

/** The two answers, which weigh the same. */
export function FinishAnswers({ finish: { say, saying }, isPlanned }: Asked) {
  const t = useExtracted();

  return (
    <>
      <Button
        busy={saying === "yes"}
        className={ON_COVER_CLASS}
        disabled={saying !== null}
        onClick={() => say("yes")}
        size="lg"
        variant="outline"
      >
        {t({ description: "[pass-option] An answer to a question on the screen.", message: "Yes" })}
      </Button>
      {isPlanned ? (
        <Button
          busy={saying === "notAll"}
          className={ON_COVER_CLASS}
          disabled={saying !== null}
          onClick={() => say("notAll")}
          size="lg"
          variant="outline"
        >
          {t({
            description: "[button] There's more of the class's topic to teach.",
            message: "Not all of it",
          })}
        </Button>
      ) : (
        <Button
          busy={saying === "noClass"}
          className={ON_COVER_CLASS}
          disabled={saying !== null}
          onClick={() => say("noClass")}
          size="lg"
          variant="outline"
        >
          {t({
            description: "[pass-option] An answer to a question on the screen.",
            message: "No",
          })}
        </Button>
      )}
    </>
  );
}

type Adding = {
  /** Whether something of theirs is open or written and not sent yet, so nothing may take it away. */
  onAdding?: (isAdding: boolean) => void;
  /** Somebody who was away would see what was on the board. */
  takesPhotos: boolean;
};

/** For whoever gives the next class, and whoever was away. It's sent with the answer. */
function AddMore({
  finish: { board, hasMore, note, saying, setNote },
  onAdding,
  takesPhotos,
}: Pick<Asked, "finish"> & Adding) {
  const t = useExtracted();
  const [open, setOpen] = useState(false);

  const show = (isOpen: boolean) => {
    setOpen(isOpen);
    onAdding?.(isOpen || hasMore);
  };

  const words = t({
    description: "What a teacher writes at the end of a class for whoever gives the next one.",
    message: "For next class",
  });

  return (
    <Drawer onOpenChange={show} open={open}>
      <DrawerTrigger render={<Button size="sm" variant="ghost" />}>
        {hasMore && <CheckIcon aria-hidden="true" data-icon="inline-start" />}
        {takesPhotos
          ? t({
              description:
                "[button] Opens where a teacher writes a note or takes photos of the board.",
              message: "Note or photo",
            })
          : t({ description: "[button] Opens where a teacher writes a note.", message: "Note" })}
      </DrawerTrigger>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{words}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-5 pt-3">
          <Textarea
            aria-label={words}
            maxLength={MAX_NOTE}
            onChange={(event) => setNote(event.target.value)}
            value={note}
          />
          {takesPhotos && <PickPhotos board={board} isSending={saying !== null} />}
        </DrawerContent>
        <DrawerFooter>
          <Button className="w-full" onClick={() => show(false)} size="lg">
            {t({
              description: "[button] Ends what a person was doing and closes it.",
              message: "Done",
            })}
          </Button>
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  );
}

/** Small, under the answers. */
export function FinishRest({ finish, isPlanned, ...adding }: Asked & Adding) {
  const t = useExtracted();

  return (
    <span className="text-muted-foreground inline-flex flex-wrap items-center justify-center gap-1 @min-[32rem]/cover:-ms-2.5">
      {isPlanned && (
        <Button
          busy={finish.saying === "noClass"}
          disabled={finish.saying !== null}
          onClick={() => finish.say("noClass")}
          size="sm"
          variant="ghost"
        >
          {t({
            description: "[button] A class of the timetable that didn't happen that day.",
            message: "There was no class",
          })}
        </Button>
      )}
      <AddMore finish={finish} {...adding} />
    </span>
  );
}
