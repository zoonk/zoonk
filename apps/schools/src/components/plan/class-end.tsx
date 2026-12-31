"use client";

import { useChange } from "@/lib/use-change";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { TaskActions } from "@zoonk/learn/_components/task-layout";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { Button } from "@zoonk/ui/components/button";
import { Textarea } from "@zoonk/ui/components/textarea";
import { CameraIcon, PencilIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { PickPhotos } from "../board-photos/photo-tiles";
import { useBoardPhotos } from "../board-photos/use-board-photos";
import { ClassCircle } from "../look/class-circle";
import { sayHowItWentAction } from "../today/how-it-went-action";
import { PlanSheet } from "./plan-sheet";

const MOST_NOTE = 1000;
const CIRCLE_SIZE = 96;

type Went = "finished" | "notYet" | "skipped";

/** Whether the class got through it, with a note and photos of the board before leaving. */
export function ClassEnd({
  className,
  exitHref,
  onSaved,
  place,
  title,
}: {
  className: string;
  exitHref: string;
  onSaved: (went: Went) => void;
  place: { classSubjectId: string; day: string; slot: number };
  /** What the class was about. */
  title: string;
}) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const board = useBoardPhotos();
  const [note, setNote] = useState("");
  const [open, setOpen] = useState<"note" | "photos" | null>(null);

  const save = (went: Went) => {
    const { slot, ...at } = place;

    const send = async () => {
      // Whoever was away sees what was on the board, so it's there before the class is said to be over.
      const isSent = went === "skipped" || (await board.send({ ...at, sessionSlot: slot }));

      const isSaved =
        isSent &&
        (await sayHowItWentAction({
          ...place,
          isFinished: went === "finished",
          note,
          state: went === "skipped" ? "skipped" : "taught",
        }));

      return isSaved ? { data: {}, status: "ready" } : { status: "failed" };
    };

    change(send, { onDone: () => onSaved(went) });
  };

  const photos = t({
    description: "[button] Takes photos of the classroom's board.",
    message: "Photo of the board",
  });

  const nextTime = t({
    description: "[button] What to remember when this class meets again.",
    message: "Note for next time",
  });

  return (
    <TaskFrame
      exitHref={exitHref}
      footer={
        <TaskActions>
          <Button disabled={pending} onClick={() => setOpen("photos")} size="xl" variant="outline">
            <CameraIcon aria-hidden="true" data-icon="inline-start" />
            {board.photos.length > 0
              ? t("{count, plural, one {# photo} other {# photos}}", { count: board.photos.length })
              : photos}
          </Button>
          <Button disabled={pending} onClick={() => setOpen("note")} size="xl" variant="outline">
            <PencilIcon aria-hidden="true" data-icon="inline-start" />
            {note.trim() ? <span className="max-w-40 truncate">{note}</span> : nextTime}
          </Button>
        </TaskActions>
      }
    >
      <div className="m-auto flex w-full max-w-md flex-col items-center gap-8 text-center">
        <div className="flex flex-col items-center gap-4">
          <ClassCircle name={className} size={CIRCLE_SIZE} />
          <div className="flex flex-col gap-1">
            <h1 className="text-3xl font-semibold tracking-tight lg:text-4xl">
              {t({
                description: "[question] Asked when a class ends: whether everything was taught.",
                message: "Did you finish?",
              })}
            </h1>
            <p className="text-muted-foreground text-base">{title}</p>
          </div>
        </div>
        <div className="flex w-full flex-col items-center gap-4">
          <div className="grid w-full grid-cols-2 gap-3">
            <Button disabled={pending} onClick={() => save("finished")} size="xl" variant="outline">
              {t({ description: "[answer] The class finished what was planned.", message: "Yes" })}
            </Button>
            <Button disabled={pending} onClick={() => save("notYet")} size="xl" variant="outline">
              {t({
                description: "[answer] The class happened and there's more of its topic to teach.",
                message: "Not all of it",
              })}
            </Button>
          </div>
          <Button disabled={pending} onClick={() => save("skipped")} size="lg" variant="ghost">
            {t("There was no class")}
          </Button>
        </div>
      </div>
      {open === "photos" && (
        <PlanSheet onClose={() => setOpen(null)} title={photos}>
          <PickPhotos board={board} isSending={pending} />
        </PlanSheet>
      )}
      {open === "note" && (
        <PlanSheet
          foot={
            <EnterButton onClick={() => setOpen(null)} size="lg">
              {t({
                description: "[button] Closes a note that keeps what was typed.",
                message: "Done",
              })}
            </EnterButton>
          }
          onClose={() => setOpen(null)}
          title={nextTime}
        >
          <Textarea
            aria-label={nextTime}
            maxLength={MOST_NOTE}
            onChange={(event) => setNote(event.target.value)}
            rows={4}
            value={note}
          />
        </PlanSheet>
      )}
    </TaskFrame>
  );
}
