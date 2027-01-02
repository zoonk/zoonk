"use client";

import { fitFile } from "@/lib/fit-file";
import { type TodayMeeting } from "@zoonk/core/schools/day/list-today";
import { noteAppWrite } from "@zoonk/learner-web/lib/http/app-write-ledger";
import { postToApp } from "@zoonk/learner-web/lib/http/post-to-app";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useState } from "react";

export type PickedPhoto = { file: File; id: string };
type Place = Pick<TodayMeeting, "classSubjectId" | "day" | "sessionSlot">;

/** Null when it didn't get through, and it can be sent again: its id makes it the same photo. */
async function sendPhoto({ file, id }: PickedPhoto, { classSubjectId, day, sessionSlot }: Place) {
  const fitted = await fitFile(file);

  if (!fitted) {
    return { status: "tooBig" };
  }

  const body = new FormData();
  body.set("classSubjectId", classSubjectId ?? "");
  body.set("day", day);
  body.set("file", fitted);
  body.set("photoId", id);
  body.set("slot", String(sessionSlot));
  return noteAppWrite(postToApp<{ status: string }>({ body, path: "/api/board-photos/new" }));
}

/** Photos of the board, on the device until the class is saved, so one with a child in it never leaves. */
export function useBoardPhotos() {
  const t = useExtracted();
  const [photos, setPhotos] = useState<readonly PickedPhoto[]>([]);
  const [leftIds, setLeftIds] = useState<readonly string[]>([]);
  const [sentIds, setSentIds] = useState<readonly string[]>([]);

  const remove = (id: string) => setPhotos((earlier) => earlier.filter((one) => one.id !== id));

  /** One after another. False when one of them still has to go. */
  const send = async (place: Place): Promise<boolean> => {
    for (const photo of photos.filter(({ id }) => !sentIds.includes(id))) {
      setLeftIds((earlier) => [...earlier, photo.id]);
      // oxlint-disable-next-line no-await-in-loop -- In the order they were taken.
      const sent = await sendPhoto(photo, place);

      if (sent?.status !== "ready") {
        if (sent) {
          remove(photo.id);
          showErrorToast(t("That photo can’t be used. Take it again."));
        }

        return false;
      }

      setSentIds((earlier) => [...earlier, photo.id]);
    }

    return true;
  };

  return {
    add: (files: readonly File[]) =>
      setPhotos((earlier) => [
        ...earlier,
        ...files.map((file) => ({ file, id: crypto.randomUUID() })),
      ]),
    /** The school may have these, even with no answer to say so, so they're taken out where the class was taught. */
    leftIds,
    photos,
    remove,
    send,
  };
}
