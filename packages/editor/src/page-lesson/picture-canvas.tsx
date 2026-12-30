"use client";

import { type DraftPicture } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { type PictureArea } from "@zoonk/core/library/steps/contract/product-screen-schemas";
import { PICTURE_BOX_CLASS, pictureBoxStyle } from "@zoonk/learn/_components/picture-box";
import { placePicture } from "@zoonk/player/lesson/_utils/picture-place";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { AreaBox } from "./area-box";
import { WHOLE, areaAround, toPicturePoint } from "./areas";

const MIDDLE = { x: 0.5, y: 0.5 };
/** About a button on a phone's screenshot, so most rings need no resizing. */
const RING_PIXELS = { height: 44, width: 88 };

/** Leaves its line and the way on in sight on a phone. */
const HEIGHT_CLASS =
  "[--picture-max-h:clamp(12rem,calc(100dvh_-_27rem),44rem)] lg:[--picture-max-h:clamp(16rem,calc(100dvh_-_20rem),52rem)]";

function Shown({ picture, style }: { picture: DraftPicture; style: React.CSSProperties }) {
  return picture.clip ? (
    <video
      autoPlay
      className="absolute max-w-none"
      loop
      muted
      playsInline
      poster={picture.url}
      src={picture.clip.url}
      style={style}
    />
  ) : (
    // oxlint-disable-next-line next/no-img-element -- A private picture, or one still on this device.
    <img alt="" className="absolute max-w-none" draggable={false} src={picture.url} style={style} />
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
  picture,
  ring,
}: {
  frame: PictureArea | null;
  /** The frame being drawn. Null when nobody is framing it. */
  framing: PictureArea | null;
  onFraming: (area: PictureArea) => void;
  onRing: (area: PictureArea | null) => void;
  picture: DraftPicture;
  ring: PictureArea | null;
}) {
  const t = useExtracted();
  const shown = framing ? WHOLE : (frame ?? WHOLE);

  function press(event: React.MouseEvent<HTMLElement>) {
    const { height, left, top, width } = event.currentTarget.getBoundingClientRect();

    // A press by key is nowhere, so its ring starts in the middle.
    const point =
      event.detail === 0
        ? MIDDLE
        : { x: (event.clientX - left) / width, y: (event.clientY - top) / height };

    onRing(
      areaAround({
        point: toPicturePoint({ frame: shown, point }),
        size: {
          height: (RING_PIXELS.height / height) * shown.height,
          width: (RING_PIXELS.width / width) * shown.width,
        },
        within: shown,
      }),
    );
  }

  return (
    <div
      className={cn(
        "bg-muted/40 relative overflow-hidden rounded-xl border select-none",
        PICTURE_BOX_CLASS,
        HEIGHT_CLASS,
      )}
      data-slot="picture-canvas"
      style={pictureBoxStyle({
        height: picture.height * shown.height,
        width: picture.width * shown.width,
      })}
    >
      <Shown picture={picture} style={placePicture(shown)} />
      {!framing && (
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
        />
      ) : (
        ring && (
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
    </div>
  );
}
