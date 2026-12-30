"use client";

import { type PictureArea } from "@zoonk/core/library/steps/contract/product-screen-schemas";
import {
  DRAWN_PICTURE_SIZE,
  PICTURE_BOX_CLASS,
  pictureBoxStyle,
} from "@zoonk/learn/_components/picture-box";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { OWN_FILES_WEB_PATH, isPrivateFileUrl, toOwnFileUrl } from "@zoonk/utils/user-blobs";
import { PauseIcon, PlayIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "../../activities/_utils/use-reduced-motion";
import { WHOLE_PICTURE, placeInFrame, placePicture } from "../_utils/picture-place";
import { type PlayableStepImage } from "../lesson-player-types";
import "./product-picture.css";

/**
 * The picture is the lesson, and a phone's screen is tall: it takes all the room its one line and
 * the bar leave. The last screen's bar has a second button.
 */
const HEIGHT_CLASS = {
  last: "[--picture-max-h:68dvh] max-sm:[--picture-max-h:clamp(8.75rem,calc(100dvh_-_20.25rem),68dvh)]",
  step: "[--picture-max-h:68dvh] max-sm:[--picture-max-h:clamp(8.75rem,calc(100dvh_-_17rem),68dvh)]",
} as const;

const PHONE_WIDTH = 100;
const COLUMN_WIDTH = 560;

function getSize({ height, width }: PlayableStepImage): { height: number; width: number } {
  return height && width ? { height, width } : DRAWN_PICTURE_SIZE.scene;
}

/** A part of the picture shows as large as a whole one would, so it's asked for that much larger. */
function getSizes(frame: PictureArea): string {
  const larger = 1 / frame.width;
  const phone = String(Math.round(PHONE_WIDTH * larger));
  const column = String(Math.round(COLUMN_WIDTH * larger));

  return `(max-width: 640px) ${phone}vw, ${column}px`;
}

function toUrl(url: string): string {
  return toOwnFileUrl({ baseUrl: OWN_FILES_WEB_PATH, url });
}

/** Plays over its still, silent and in a loop, and holds still for whoever asks their device for less motion. */
function Clip({
  clip,
  image,
  style,
}: {
  clip: NonNullable<PlayableStepImage["clip"]>;
  image: PlayableStepImage;
  style: React.CSSProperties;
}) {
  const t = useExtracted();
  const isStill = useReducedMotion();
  const video = useRef<HTMLVideoElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    const element = video.current;

    if (!element || isStill) {
      return;
    }

    // A browser that saves battery refuses, and the still stays with its button.
    element.play().catch(() => null);
    return () => element.pause();
  }, [isStill]);

  function toggle() {
    const element = video.current;

    if (element?.paused) {
      element.play().catch(() => null);
    } else {
      element?.pause();
    }
  }

  return (
    <>
      <video
        aria-label={image.alt}
        className="absolute max-w-none"
        loop
        muted
        onPause={() => setIsPlaying(false)}
        onPlay={() => setIsPlaying(true)}
        playsInline
        poster={toUrl(image.url)}
        preload="auto"
        ref={video}
        src={toUrl(clip.url)}
        style={style}
      />
      <Button
        aria-label={
          isPlaying
            ? t("Pause")
            : t({ description: "[play-clip] Starts a short silent video", message: "Play" })
        }
        className="bg-background/90 absolute right-2 bottom-2"
        onClick={toggle}
        size="icon"
        variant="outline"
      >
        {isPlaying ? <PauseIcon aria-hidden="true" /> : <PlayIcon aria-hidden="true" />}
      </Button>
    </>
  );
}

function Still({
  alt,
  frame,
  image,
  ...props
}: Pick<React.ComponentProps<typeof Image>, "className" | "loading" | "preload"> & {
  alt: string;
  frame: PictureArea;
  image: PlayableStepImage;
}) {
  const { height, width } = getSize(image);

  return (
    <Image
      {...props}
      alt={alt}
      height={height}
      sizes={getSizes(frame)}
      src={toUrl(image.url)}
      style={placePicture(frame)}
      unoptimized={isPrivateFileUrl(image.url)}
      width={width}
    />
  );
}

/** The picture of a screen still to come, asked for at the size it shows there, so it's ready when it does. */
export function UpcomingProductPicture({
  frame = WHOLE_PICTURE,
  image,
}: {
  frame?: PictureArea;
  image: PlayableStepImage;
}) {
  return <Still alt="" frame={frame} image={image} loading="eager" />;
}

/**
 * A real picture of a product: the part of it that matters, still or moving, and the one thing to
 * press on it. Pressing it goes on, as it would in the product.
 */
export function ProductPicture({
  frame = WHOLE_PICTURE,
  image,
  isLast = false,
  onPress,
  priority = false,
  ring,
  ringName,
}: {
  frame?: PictureArea;
  image: PlayableStepImage;
  /** The screen that leads into the product. */
  isLast?: boolean;
  onPress: () => void;
  priority?: boolean;
  ring?: PictureArea;
  /** What the screen's own words call it. */
  ringName: string | null;
}) {
  const t = useExtracted();
  const { height, width } = getSize(image);

  return (
    <div
      className={cn(
        "bg-muted/40 relative overflow-hidden rounded-xl border",
        PICTURE_BOX_CLASS,
        HEIGHT_CLASS[isLast ? "last" : "step"],
      )}
      data-slot="product-picture"
      style={pictureBoxStyle({ height: height * frame.height, width: width * frame.width })}
    >
      {image.clip ? (
        <Clip clip={image.clip} image={image} style={placePicture(frame)} />
      ) : (
        <Still
          alt={image.alt}
          className="absolute max-w-none"
          frame={frame}
          image={image}
          preload={priority}
        />
      )}
      {ring && (
        <button
          aria-label={ringName ?? t("Press here to go on")}
          className="product-ring hit-area focus-visible:ring-ring/50 absolute rounded-lg outline-none focus-visible:ring-3"
          onClick={onPress}
          style={placeInFrame({ area: ring, frame })}
          type="button"
        />
      )}
    </div>
  );
}
