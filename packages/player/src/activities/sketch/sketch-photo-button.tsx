"use client";
import { type ActivityAnswer } from "@zoonk/core/library/activities/activity-answer-schema";
import { Button } from "@zoonk/ui/components/button";
import { CameraIcon } from "lucide-react";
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

/** For a drawing made on paper: the device asks whether to take the photo or pick one. */
export function SketchPhotoButton({
  onPhoto,
  reopened,
  stepId,
}: {
  onPhoto: (photo: ActivityAnswer) => void;
  /** The run of a drawing left for later, whose lesson is over. */
  reopened?: string;
  stepId: string;
}) {
  const t = useExtracted();
  const { actions } = useLessonPlayer();
  const picker = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<"adding" | "failed" | "idle">("idle");

  async function upload(file?: File) {
    if (!file) {
      return;
    }

    setStatus("adding");

    const path = await jpeg(file)
      .then((photo) => photo && actions.uploadSketch?.({ file: photo, reopened, stepId }))
      .catch(() => null);

    setStatus(path ? "idle" : "failed");

    if (path) {
      onPhoto({ kind: "sketchPhoto", pathname: path });
    }
  }

  return (
    <>
      <input
        accept="image/*"
        hidden
        onChange={(event) => {
          void upload(event.target.files?.[0]);
          event.target.value = "";
        }}
        ref={picker}
        type="file"
      />
      <Button
        aria-label={t("Add photo")}
        busy={status === "adding"}
        className="absolute inset-s-1.5 bottom-1.5"
        onClick={() => picker.current?.click()}
        size="icon"
        variant="ghost"
      >
        <CameraIcon aria-hidden="true" />
      </Button>
      {status === "failed" && (
        <p className="pt-2 text-sm" role="alert">
          {t("Couldn’t add the photo. Try again or draw on the pad.")}
        </p>
      )}
    </>
  );
}
