"use client";

import { type DraftPicture } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { type PictureArea } from "@zoonk/core/library/steps/contract/product-screen-schemas";
import { placePicture } from "@zoonk/player/lesson/_utils/picture-place";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { AreaBox } from "./area-box";
import { WHOLE, areaAround, toPicturePoint } from "./areas";

const MIDDLE = { x: 0.5, y: 0.5 };
/** About a button on a phone's screenshot, so most rings need no resizing. */
const RING_PIXELS = { height: 44, width: 88 };

/** Leaves its line and the way on in sight, on a phone too. */
const HEIGHT_CLASS =
  "[--picture-max-h:clamp(15rem,calc(100dvh_-_32rem),44rem)] lg:[--picture-max-h:clamp(16rem,calc(100dvh_-_18rem),52rem)]";

/** The picture as large as its shape lets it be, and its tools right beside it. */
const ROW_CLASS =
  "grid w-full grid-cols-[min(100%_-_3.25rem,var(--picture-max-h)*var(--picture-ratio))_auto] justify-center gap-2";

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
  teaches,
  tools,
}: {
  frame: PictureArea | null;
  /** The frame being drawn. Null when nobody is framing it. */
  framing: PictureArea | null;
  onFraming: (area: PictureArea) => void;
  onRing: (area: PictureArea | null) => void;
  picture: DraftPicture;
  ring: PictureArea | null;
  /** Says how a ring is put there, for someone who never did. */
  teaches: boolean;
  tools: React.ReactNode;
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

  const style: CSSPropertiesWithVariables = {
    "--picture-ratio": (picture.width * shown.width) / (picture.height * shown.height),
  };

  return (
    <div className={cn(ROW_CLASS, HEIGHT_CLASS)} style={style}>
      <div
        className="bg-muted/40 relative aspect-(--picture-ratio) overflow-hidden rounded-xl border select-none"
        data-slot="picture-canvas"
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
