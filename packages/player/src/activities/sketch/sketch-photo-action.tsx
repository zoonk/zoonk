"use client";
import { type ActivityAnswer } from "@zoonk/core/library/activities/activity-answer-schema";
import { QuestionSecondAction } from "@zoonk/learn/_components/question-actions";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";
import { useLessonPlayer } from "../../lesson/lesson-player-context";

const QUALITY = 0.85;
const EDGE = 1024;

async function jpeg(file: File) {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, EDGE / Math.max(bitmap.width, bitmap.height));
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  context?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  if (!context) {
    return null;
  }

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, "image/jpeg", QUALITY);
  });

  return blob ? new File([blob], "sketch.jpg", { type: blob.type }) : null;
}

export function SketchPhotoAction({
  disabled,
  reopened,
  stepId,
  choose,
  remove,
}: {
  disabled: boolean;
  reopened?: string;
  stepId: string;
  choose: (photo: ActivityAnswer | null) => void;
  remove: boolean;
}) {
  const { actions } = useLessonPlayer();
  const t = useExtracted();
  const camera = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function upload(file?: File) {
    if (!file) {
      return;
    }

    setBusy(true);
    setOpen(false);

    const path = await jpeg(file)
      .then((photo) => photo && actions.uploadSketch?.({ file: photo, reopened, stepId }))
      .catch(() => null);

    setBusy(false);
    setFailed(!path);

    if (path) {
      choose({ kind: "sketchPhoto", pathname: path });
    }
  }

  if (remove) {
    return (
      <QuestionSecondAction disabled={disabled} onClick={() => choose(null)}>
        {t("Remove photo")}
      </QuestionSecondAction>
    );
  }

  return (
    <>
      <input
        hidden
        type="file"
        accept="image/*"
        capture="environment"
        ref={camera}
        onChange={(event) => {
          void upload(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      <input
        hidden
        type="file"
        accept="image/*"
        ref={picker}
        onChange={(event) => {
          void upload(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      {failed && <p role="alert">{t("Couldn’t add the photo. Try again or draw on the pad.")}</p>}
      {open ? (
        <>
          <QuestionSecondAction disabled={disabled} onClick={() => camera.current?.click()}>
            {t("Take photo")}
          </QuestionSecondAction>
          <QuestionSecondAction disabled={disabled} onClick={() => picker.current?.click()}>
            {t("Photo library")}
          </QuestionSecondAction>
          <QuestionSecondAction disabled={disabled} onClick={() => setOpen(false)}>
            {t("Cancel")}
          </QuestionSecondAction>
        </>
      ) : (
        <QuestionSecondAction disabled={disabled || busy} onClick={() => setOpen(true)}>
          {busy ? t("Adding photo…") : t("Add photo")}
        </QuestionSecondAction>
      )}
    </>
  );
}
