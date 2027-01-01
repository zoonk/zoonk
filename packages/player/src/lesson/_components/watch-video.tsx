"use client";

import {
  ZoomDialog,
  ZoomDialogHeader,
  ZoomDialogPopup,
} from "@zoonk/learn/_components/zoom-dialog";
import { Button } from "@zoonk/ui/components/button";
import { PlayIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type PictureCorner } from "../_utils/picture-place";
import "../company-lesson.css";

/**
 * Plays a company's own video over the page, from the host it's on. Nothing of that host loads
 * before the press, so it never learns who only read the lesson.
 */
export function WatchVideo({
  corner = "bottom-right",
  isLarge = false,
  title,
  url,
}: {
  corner?: PictureCorner;
  /** In the middle of its picture, which is there to be played. Otherwise in a `corner` of it. */
  isLarge?: boolean;
  /** What the video is about. */
  title: string;
  url: string;
}) {
  const t = useExtracted();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button
        aria-haspopup="dialog"
        aria-label={t({
          description:
            "The play button on a picture, which opens a video of it. {title} is what the lesson or the course is called.",
          message: "Watch: {title}",
          values: { title },
        })}
        className="watch-video"
        data-corner={corner}
        data-large={isLarge || undefined}
        data-slot="watch-video"
        onClick={() => setIsOpen(true)}
        size="icon"
        variant="outline"
      >
        <PlayIcon aria-hidden="true" />
      </Button>
      <ZoomDialog onOpenChange={setIsOpen} open={isOpen}>
        <ZoomDialogPopup className="dark watched-video text-foreground">
          <ZoomDialogHeader title={title} />
          <div className="flex min-h-0 flex-1 items-center justify-center sm:px-6">
            <iframe
              allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
              allowFullScreen
              className="max-h-full w-full border-0"
              // oxlint-disable-next-line react/iframe-missing-sandbox -- Only the players `readVideoAddress` knows, which need their scripts and their own origin to play. None can take the lesson's tab elsewhere.
              sandbox="allow-forms allow-popups allow-popups-to-escape-sandbox allow-presentation allow-same-origin allow-scripts"
              src={url}
              title={title}
            />
          </div>
        </ZoomDialogPopup>
      </ZoomDialog>
    </>
  );
}
