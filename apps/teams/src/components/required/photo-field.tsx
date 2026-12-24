"use client";

import { sendPhoto } from "@/lib/send-photo";
import { FileButton } from "@zoonk/ui/components/file-button";
import { Spinner } from "@zoonk/ui/components/spinner";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { CameraIcon, CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useState } from "react";

const ACCEPT = "image/jpeg,image/png,image/webp,image/heic,application/pdf";

export type Photo = {
  /** Shows it on the screen, in this browser alone. Null for a PDF. */
  preview: string | null;
  url: string;
};

function PhotoMark({ isSending, isSent }: { isSending: boolean; isSent: boolean }) {
  if (isSending) {
    return <Spinner aria-hidden="true" data-icon="inline-start" />;
  }

  return isSent ? (
    <CheckIcon aria-hidden="true" className="text-success" data-icon="inline-start" />
  ) : (
    <CameraIcon aria-hidden="true" data-icon="inline-start" />
  );
}

/** Takes or picks a photo and sends it ahead, so the press that records it has nothing to wait for. */
export function PhotoField({
  children,
  company,
  onChange,
  photo,
  size = "lg",
  whose,
}: {
  /** What it's a photo of. */
  children: string;
  company: string;
  onChange: (photo: Photo) => void;
  photo: Photo | null;
  /** `sm` at the end of a row. */
  size?: "lg" | "sm";
  whose: "company" | "person";
}) {
  const t = useExtracted();
  const [sending, setSending] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);

  // The browser keeps the picture until it's told to let go.
  useEffect(
    () => () => {
      if (preview) {
        URL.revokeObjectURL(preview);
      }
    },
    [preview],
  );

  const send = async (file: File) => {
    setSending(true);
    const stored = await sendPhoto({ company, file, whose });
    setSending(false);

    if (stored?.status === "ready") {
      const shown = file.type.startsWith("image/") ? URL.createObjectURL(file) : null;
      setPreview(shown);
      onChange({ preview: shown, url: stored.url });
      return;
    }

    showErrorToast(
      stored?.status === "refused"
        ? t({
            description: "Somebody sent a file that isn't a photo or a PDF, or is too big.",
            message: "Send a photo or a PDF of up to 4 MB.",
          })
        : t("Something went wrong. Try again."),
    );
  };

  return (
    <div className="flex flex-col items-start gap-3">
      {photo?.preview && (
        // oxlint-disable-next-line nextjs/no-img-element -- It's on this device and nowhere else.
        <img
          alt={children}
          className="border-border max-h-64 w-auto max-w-full rounded-xl border"
          src={photo.preview}
        />
      )}
      <FileButton
        accept={ACCEPT}
        disabled={sending}
        onChange={(event) => {
          const [file] = event.target.files ?? [];
          event.target.value = "";

          if (file) {
            void send(file);
          }
        }}
        size={size}
      >
        <PhotoMark isSending={sending} isSent={photo !== null} />
        {children}
      </FileButton>
    </div>
  );
}
