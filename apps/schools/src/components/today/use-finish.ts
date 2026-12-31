"use client";

import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { safeAsync } from "@zoonk/utils/error";
import { useState, useTransition } from "react";
import { useBoardPhotos } from "../board-photos/use-board-photos";
import { sayHowItWentAction } from "./finish-action";

export type Finish = "noClass" | "notAll" | "yes";

/** What the class diary gets, with the note and the photos somebody added before they answered. */
export function useFinish({
  meeting,
  onSaid,
}: {
  meeting: { classSubjectId: string | null; day: string; sessionSlot: number };
  onSaid: (answer: Finish) => void;
}) {
  const onFailed = useChangeSaveFailed();
  const board = useBoardPhotos();
  const [note, setNote] = useState("");
  const [saying, setSaying] = useState<Finish | null>(null);
  const [isSaving, startSaving] = useTransition();
  const { classSubjectId, day, sessionSlot: slot } = meeting;

  const say = (answer: Finish) => {
    setSaying(answer);

    startSaving(async () => {
      // An answer takes the class off the page, so its photos go first.
      const { data: isSaved } = await safeAsync(
        async () =>
          (answer === "noClass" || (await board.send(meeting))) &&
          sayHowItWentAction({
            classSubjectId: classSubjectId ?? "",
            day,
            isFinished: answer === "yes",
            note,
            slot,
            state: answer === "noClass" ? "skipped" : "taught",
          }),
      );

      if (isSaved) {
        onSaid(answer);
      } else {
        onFailed();
      }
    });
  };

  return {
    board,
    hasMore: note.trim() !== "" || board.photos.length > 0,
    note,
    say,
    saying: isSaving ? saying : null,
    setNote,
  };
}
