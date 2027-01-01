"use client";

import { useLoadFailed } from "@zoonk/learn/_utils/use-load-failed";
import { Button } from "@zoonk/ui/components/button";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { PlayIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type PictureCorner } from "../_utils/picture-place";
import "../company-lesson.css";

/** The window it plays in loads after the page, which is there to be read. */
const videoWindow = createOnDemand(() => import("./watched-video"));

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
  const loadFailed = useLoadFailed();
  const [isOpen, setIsOpen] = useState<boolean | null>(null);
  const WatchedVideo = videoWindow.useModule({ enabled: isOpen !== null })?.WatchedVideo;
  videoWindow.useLoadAfterPage();

  async function open() {
    setIsOpen(true);

    if (!(await videoWindow.load())) {
      setIsOpen(false);
      loadFailed();
    }
  }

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
        busy={isOpen === true && !WatchedVideo}
        className="watch-video"
        data-corner={corner}
        data-large={isLarge || undefined}
        data-slot="watch-video"
        onClick={() => void open()}
        size="icon"
        variant="outline"
      >
        <PlayIcon aria-hidden="true" />
      </Button>
      {WatchedVideo && (
        <WatchedVideo isOpen={isOpen === true} onOpenChange={setIsOpen} title={title} url={url} />
      )}
    </>
  );
}
