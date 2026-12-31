"use client";

import { type DraftPicture } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { type PictureArea } from "@zoonk/core/library/steps/contract/product-screen-schemas";
import { placeInFrame, placePicture } from "@zoonk/player/lesson/_utils/picture-place";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useRef } from "react";
import { AreaBox } from "./area-box";
import { WHOLE, areaAround, ringWithin, toPicturePoint } from "./areas";
import { fitRing } from "./fit-ring";
import { readPixels } from "./read-pixels";

const MIDDLE = { x: 0.5, y: 0.5 };
/** For a press where no button stands out, such as on a photo. */
const RING_SHARE = 0.18;

/** Leaves its line and the way on in sight, on a phone too. */
const HEIGHT_CLASS =
  "[--picture-max-h:clamp(15rem,calc(100dvh_-_32rem),44rem)] lg:[--picture-max-h:clamp(16rem,calc(100dvh_-_22rem),52rem)]";

/** The picture as large as its shape lets it be, and its tools right beside it. */
const ROW_CLASS =
  "grid w-full grid-cols-[min(100%_-_3.25rem,var(--picture-max-h)*var(--picture-ratio))_auto] justify-center gap-2";

function Shown({
  mediaRef,
  picture,
  style,
}: {
  mediaRef: React.RefObject<HTMLImageElement | HTMLVideoElement | null>;
  picture: DraftPicture;
  style: React.CSSProperties;
}) {
  return picture.clip ? (
    <video
      autoPlay
      className="absolute max-w-none"
      // A ring is fitted to its pixels, which a browser reads only of a file its address shares.
      crossOrigin="anonymous"
      loop
      muted
      playsInline
      poster={picture.url}
      ref={(element) => {
        mediaRef.current = element;
      }}
      src={picture.clip.url}
      style={style}
    />
  ) : (
    // oxlint-disable-next-line next/no-img-element -- A private picture, or one still on this device.
    <img
      alt=""
      className="absolute max-w-none"
      crossOrigin="anonymous"
      draggable={false}
      ref={(element) => {
        mediaRef.current = element;
      }}
      src={picture.url}
      style={style}
    />
  );
}

/**
 * A picture as its lesson shows it. A press rings what people press; while it's being framed, the
 * whole picture shows and a box over it says which part stays.
 */
export function PictureCanvas({
  frame,
  framing,
  onFraming,
  onRing,
  onUnframe,
  picture,
  ring,
  teaches,
  tools,
}: {
  frame: PictureArea | null;
  /** The frame being drawn. Null when nobody is framing it. */
  framing: PictureArea | null;
  onFraming: (area: PictureArea) => void;
  /** Left out where nothing on the picture is pressed. */
  onRing?: (area: PictureArea | null) => void;
  /** Leaves the frame as it was. */
  onUnframe: () => void;
  picture: DraftPicture;
  ring: PictureArea | null;
  /** Says how a ring is put there, for someone who never did. */
  teaches: boolean;
  tools: React.ReactNode;
}) {
  const t = useExtracted();
  const mediaRef = useRef<HTMLImageElement | HTMLVideoElement>(null);
  const shown = framing ? WHOLE : (frame ?? WHOLE);

  function press(event: React.MouseEvent<HTMLElement>) {
    const { height, left, top, width } = event.currentTarget.getBoundingClientRect();

    // A press by key is nowhere, so its ring starts in the middle.
    const point =
      event.detail === 0
        ? MIDDLE
        : { x: (event.clientX - left) / width, y: (event.clientY - top) / height };

    const at = toPicturePoint({ frame: shown, point });
    const pixels = mediaRef.current && readPixels(mediaRef.current);
    const fitted = pixels && fitRing({ pixels, point: at });

    onRing?.(
      (fitted && ringWithin({ frame: shown, ring: fitted })) ??
        areaAround({
          point: at,
          size: { height: (RING_SHARE * picture.width) / picture.height, width: RING_SHARE },
          within: shown,
        }),
    );
  }

  const style: CSSPropertiesWithVariables = {
    "--picture-ratio": (picture.width * shown.width) / (picture.height * shown.height),
  };

  return (
    <div className={cn(ROW_CLASS, HEIGHT_CLASS)} style={style}>
      <div className="relative aspect-(--picture-ratio) select-none" data-slot="picture-canvas">
        <div className="bg-muted/40 absolute inset-0 overflow-hidden rounded-xl border">
          <Shown mediaRef={mediaRef} picture={picture} style={placePicture(shown)} />
          {framing && (
            <span
              aria-hidden="true"
              className="absolute shadow-[0_0_0_200vmax_rgb(0_0_0/0.55)]"
              style={placeInFrame({ area: framing, frame: WHOLE })}
            />
          )}
        </div>
        {!framing && onRing && (
          <button
            aria-label={t("Ring what they press")}
            className="focus-visible:ring-ring/50 absolute inset-0 cursor-crosshair rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-inset"
            onClick={press}
            type="button"
          />
        )}
        {framing ? (
          <AreaBox
            area={framing}
            frame={WHOLE}
            look="frame"
            name={t("The part people see")}
            onChange={onFraming}
            onLeave={onUnframe}
          />
        ) : (
          ring &&
          onRing && (
            <AreaBox
              area={ring}
              frame={shown}
              look="ring"
              name={t({
                description: "The ring someone draws on a screenshot around the button to press.",
                message: "Ring",
              })}
              onChange={onRing}
              onRemove={() => onRing(null)}
            />
          )
        )}
        {teaches && !framing && (
          <p className="bg-foreground text-background pointer-events-none absolute inset-x-3 bottom-3 rounded-lg px-3 py-1.5 text-center text-sm font-medium text-balance">
            {t("Press what they press")}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-2">{tools}</div>
    </div>
  );
}
