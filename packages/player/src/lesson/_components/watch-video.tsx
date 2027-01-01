"use client";

import { createOpensOnDemand } from "@zoonk/learn/_utils/opens-on-demand";
import { Button } from "@zoonk/ui/components/button";
import { PlayIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type PictureCorner } from "../_utils/picture-place";
import "../company-lesson.css";

const useVideoWindow = createOpensOnDemand(() => import("./watched-video"));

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
  const { isOpen, loaded, setOpen } = useVideoWindow();
  const WatchedVideo = loaded?.WatchedVideo;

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
        busy={isOpen && !WatchedVideo}
        className="watch-video"
        data-corner={corner}
        data-large={isLarge || undefined}
        data-slot="watch-video"
        onClick={() => setOpen(true)}
        size="icon"
        variant="outline"
      >
        <PlayIcon aria-hidden="true" />
      </Button>
      {WatchedVideo && (
        <WatchedVideo isOpen={isOpen} onOpenChange={setOpen} title={title} url={url} />
      )}
    </>
  );
}
