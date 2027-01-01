"use client";

import { type PictureArea } from "@zoonk/core/library/steps/contract/product-screen-schemas";
import {
  DRAWN_PICTURE_SIZE,
  PICTURE_BOX_CLASS,
  pictureBoxStyle,
} from "@zoonk/learn/_components/picture-box";
import { Button } from "@zoonk/ui/components/button";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { cn } from "@zoonk/ui/lib/utils";
import { OWN_FILES_WEB_PATH, isPrivateFileUrl, toOwnFileUrl } from "@zoonk/utils/user-blobs";
import { PauseIcon, PlayIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "../../activities/_utils/use-reduced-motion";
import { StepImageFallback } from "../../components/step-image";
import { WHOLE_PICTURE, pickCorner, placePicture, placeRing } from "../_utils/picture-place";
import { useLessonPlayerConfig } from "../lesson-player-context";
import { type PlayableStepImage } from "../lesson-player-types";
import "../company-lesson.css";

const PHONE_WIDTH = 100;
const COLUMN_WIDTH = 560;
/** `.page-screen`'s own width, in rem. */
const PAGE_WIDTH = 54;

function getSize({ height, width }: PlayableStepImage): { height: number; width: number } {
  return height && width ? { height, width } : DRAWN_PICTURE_SIZE.scene;
}

export function getShownSize({
  frame = WHOLE_PICTURE,
  image,
}: {
  frame?: PictureArea;
  image: PlayableStepImage;
}): { height: number; width: number } {
  const { height, width } = getSize(image);
  return { height: height * frame.height, width: width * frame.width };
}

/** A part of the picture shows as large as a whole one would, so it's asked for that much larger. */
function getSizes({ frame, isPage }: { frame: PictureArea; isPage: boolean }): string {
  const larger = 1 / frame.width;
  const phone = String(Math.round(PHONE_WIDTH * larger));
  const column = String(Math.round(COLUMN_WIDTH * larger));
  const page = String(Math.round(PAGE_WIDTH * larger));

  return [
    `(max-width: 640px) ${phone}vw`,
    isPage && `(min-width: 64rem) and (pointer: fine) ${page}rem`,
    `${column}px`,
  ]
    .filter(Boolean)
    .join(", ");
}

function toUrl(url: string): string {
  return toOwnFileUrl({ baseUrl: OWN_FILES_WEB_PATH, url });
}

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
}: Pick<React.ComponentProps<typeof Image>, "className" | "loading" | "onError" | "preload"> & {
  alt: string;
  frame: PictureArea;
  image: PlayableStepImage;
}) {
  const { companyScreens } = useLessonPlayerConfig();
  const { height, width } = getSize(image);

  return (
    <Image
      {...props}
      alt={alt}
      height={height}
      sizes={getSizes({ frame, isPage: companyScreens !== null })}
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

export function ProductPicture({
  frame = WHOLE_PICTURE,
  image,
  isLast = false,
  onPress,
  priority = false,
  ring,
  ringName,
  video,
}: {
  frame?: PictureArea;
  image: PlayableStepImage;
  isLast?: boolean;
  onPress: () => void;
  priority?: boolean;
  ring?: PictureArea;
  ringName: string | null;
  /** What plays over it. `isWhole` is all of a video, and not one step's part of it. */
  video?: { isWhole: boolean; title: string; url: string } | null;
}) {
  const t = useExtracted();
  const { companyScreens } = useLessonPlayerConfig();
  const shown = getShownSize({ frame, image });

  const boxStyle: CSSPropertiesWithVariables = {
    ...pictureBoxStyle(shown),
    "--picture-height": `${String(shown.height)}px`,
  };

  const [lostUrl, setLostUrl] = useState<string | null>(null);
  const isLost = lostUrl === image.url && !image.clip;

  return (
    <div
      className={cn(
        "product-picture bg-muted/40 relative overflow-hidden rounded-xl border",
        PICTURE_BOX_CLASS,
      )}
      data-last={isLast || undefined}
      data-slot="product-picture"
      style={boxStyle}
    >
      {image.clip && <Clip clip={image.clip} image={image} style={placePicture(frame)} />}
      {!image.clip && !isLost && (
        <Still
          alt={image.alt}
          className="absolute max-w-none"
          frame={frame}
          image={image}
          onError={() => setLostUrl(image.url)}
          preload={priority}
        />
      )}
      {isLost && (
        <div className="absolute inset-0">
          <StepImageFallback prompt={image.alt} />
        </div>
      )}
      {ring && (
        <button
          aria-label={ringName ?? t("Press here to go on")}
          className="product-ring hit-area focus-visible:ring-ring/50 absolute rounded-lg outline-none focus-visible:ring-3"
          onClick={onPress}
          style={placeRing({ area: ring, frame })}
          type="button"
        />
      )}
      {video && companyScreens && (
        <companyScreens.Video
          corner={pickCorner({ frame, ring })}
          isLarge={video.isWhole}
          title={video.title}
          url={video.url}
        />
      )}
    </div>
  );
}
