"use client";

import {
  ZoomDialog,
  ZoomDialogHeader,
  ZoomDialogPopup,
} from "@zoonk/learn/_components/zoom-dialog";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { PlayIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type PictureCorner } from "../_utils/picture-place";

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
        className={cn(
          // It lies on any picture, light or dark, whatever the page wears.
          "absolute rounded-full border-white/30 bg-black/75 text-white hover:bg-black/85 hover:text-white",
          isLarge
            ? "inset-0 m-auto size-16 [&_svg]:size-7"
            : cn("bottom-2", corner === "bottom-left" ? "left-2" : "right-2"),
        )}
        data-slot="watch-video"
        onClick={() => setIsOpen(true)}
        size="icon"
        variant="outline"
      >
        <PlayIcon aria-hidden="true" className="translate-x-px fill-current" />
      </Button>
      <ZoomDialog onOpenChange={setIsOpen} open={isOpen}>
        <ZoomDialogPopup className="dark text-foreground bg-black">
          <ZoomDialogHeader title={title} />
          <div className="flex min-h-0 flex-1 items-center justify-center pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
            <iframe
              allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
              allowFullScreen
              className="aspect-video max-h-full w-full max-w-[calc((100dvh-6rem)*16/9)] border-0"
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
