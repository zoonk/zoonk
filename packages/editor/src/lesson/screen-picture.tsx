"use client";

import { BRAND_PRICES } from "@zoonk/company-prices/brand-amounts";
import { useEstimatedPrice } from "@zoonk/company-prices/estimated-price";
import {
  IMAGE_CONTENT_TYPES,
  MAX_SOURCE_UPLOAD_BYTES,
} from "@zoonk/core/library/sources/source-limits";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { FileButton } from "@zoonk/ui/components/file-button";
import { Spinner } from "@zoonk/ui/components/spinner";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { takeFiles } from "@zoonk/ui/lib/take-files";
import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { ImageIcon, PencilRulerIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useTransition } from "react";
import { TextField } from "../changes/text-field";
import { type ScreenView } from "./draft-views";
import { type ScreenEdit } from "./draft-writes";
import { useLessonActions } from "./lesson-actions";
import { sendPicture } from "./send-picture";

const MAX_ALT = 300;

function readImage(content: JsonObject): JsonObject | null {
  return isJsonObject(content.image) ? content.image : null;
}

function readAlt(content: JsonObject): string {
  const alt = readImage(content)?.alt;
  return typeof alt === "string" ? alt : "";
}

function withoutImage({ image: _image, ...content }: JsonObject): JsonObject {
  return content;
}

function PictureWords({
  isMissing,
  onChange,
  view: { content, isDrawn },
}: {
  isMissing: boolean;
  onChange: (edit: ScreenEdit) => void;
  view: ScreenView;
}) {
  const t = useExtracted();

  return (
    <div data-missing={isMissing || undefined}>
      <TextField
        isLong
        label={
          isDrawn ? t("What should it show?") : t("What it shows, for people who can’t see it")
        }
        maxLength={MAX_ALT}
        onChange={(alt) =>
          onChange((now) => ({
            content: {
              ...now.content,
              image: { ...readImage(now.content), alt, ...(now.isDrawn && { prompt: alt }) },
            },
          }))
        }
        value={readAlt(content)}
      />
      {isMissing && (
        <p className="text-destructive-text mt-2 text-sm" role="alert">
          {t("Fill this in.")}
        </p>
      )}
    </div>
  );
}

/** A screen's picture, and once it's picked, everything that can be done with it. */
export function ScreenPicture({
  canEdit,
  isMissing,
  isOpen,
  lessonId,
  onChange,
  onOpenChange,
  view,
}: {
  canEdit: boolean;
  isMissing: boolean;
  isOpen: boolean;
  lessonId: string;
  onChange: (edit: ScreenEdit) => void;
  onOpenChange: (open: boolean) => void;
  view: ScreenView;
}) {
  const t = useExtracted();
  const actions = useLessonActions();
  const price = useEstimatedPrice(useAppLocale());
  const [sending, startTransition] = useTransition();
  const { content, isDrawn, picture } = view;
  const isShown = isDrawn || picture !== null;

  function send(file: File) {
    if (file.size > MAX_SOURCE_UPLOAD_BYTES) {
      showErrorToast(t("That picture is over 20 MB. Choose a smaller one."));
      return;
    }

    startTransition(async () => {
      const { data } = await safeAsync(() => sendPicture({ actions, file, lessonId }));

      if (data?.status === "added") {
        onChange((now) => ({
          content: {
            ...now.content,
            image: { alt: now.isDrawn ? "" : readAlt(now.content), prompt: "" },
          },
          isDrawn: false,
          picture: data.picture,
        }));
      } else if (data?.status === "tooSmall") {
        showErrorToast(t("That picture is too small to look sharp. Choose a larger one."));
      } else if (data?.status === "unreadable") {
        showErrorToast(t("We couldn’t open that picture. Try a PNG or JPEG."));
      } else {
        showErrorToast(t("That didn’t work. Try again."));
      }
    });
  }

  if (!isShown && !isOpen) {
    return null;
  }

  return (
    <div className="flex flex-col gap-4">
      {isDrawn && (
        <div className="text-muted-foreground flex aspect-video w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed text-sm">
          <PencilRulerIcon aria-hidden="true" className="size-5" />
          {t("We draw it when you publish.")}
        </div>
      )}
      {picture &&
        (canEdit ? (
          <button
            aria-expanded={isOpen}
            aria-label={t("Change this picture")}
            className={cn(
              "focus-visible:ring-ring/50 relative w-full rounded-xl outline-none focus-visible:ring-[3px]",
              isOpen && "ring-ring ring-2",
            )}
            onClick={() => onOpenChange(!isOpen)}
            type="button"
          >
            {/* oxlint-disable-next-line next/no-img-element -- A stored lesson picture, already sized. */}
            <img alt={readAlt(content)} className="w-full rounded-xl border" src={picture.url} />
          </button>
        ) : (
          // oxlint-disable-next-line next/no-img-element -- A stored lesson picture, already sized.
          <img alt={readAlt(content)} className="w-full rounded-xl border" src={picture.url} />
        ))}
      {canEdit && (isOpen || isDrawn) && (
        <>
          {isShown && <PictureWords isMissing={isMissing} onChange={onChange} view={view} />}
          <div className="flex flex-wrap items-center gap-2">
            <FileButton
              accept={IMAGE_CONTENT_TYPES.join(",")}
              disabled={sending}
              onChange={(event) => {
                const [file] = takeFiles(event.target);

                if (file) {
                  send(file);
                }
              }}
              size="lg"
            >
              {sending ? (
                <Spinner aria-hidden="true" />
              ) : (
                <ImageIcon aria-hidden="true" data-icon="inline-start" />
              )}
              {picture ? t("Use another picture") : t("Use my picture")}
            </FileButton>
            {!isDrawn && (
              <Button
                disabled={sending}
                icon={<PencilRulerIcon aria-hidden="true" />}
                onClick={() =>
                  onChange((now) => ({
                    content: { ...now.content, image: { alt: "", prompt: "" } },
                    isDrawn: true,
                    picture: null,
                  }))
                }
                size="lg"
                variant="outline"
              >
                {t("Draw one for me")}
                <span className="text-muted-foreground font-mono text-xs font-normal">
                  {price(BRAND_PRICES.newPictureAi)}
                </span>
              </Button>
            )}
            <Button
              disabled={sending}
              onClick={() => {
                onOpenChange(false);

                if (isShown) {
                  onChange((now) => ({
                    content: withoutImage(now.content),
                    isDrawn: false,
                    picture: null,
                  }));
                }
              }}
              size="lg"
              variant="ghost"
            >
              {isShown
                ? t({ description: "Takes a picture off a screen.", message: "Take it off" })
                : t("Cancel")}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
