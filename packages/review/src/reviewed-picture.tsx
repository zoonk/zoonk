import { type ScreenPicture } from "@zoonk/core/brands/changes/get-brand-change-review";
import { WHOLE_PICTURE, placePicture, placeRing } from "@zoonk/player/lesson/_utils/picture-place";

/** The most of a screen one takes, so a phone's tall picture is read whole; less where many are read together. */
const HEIGHT = "var(--review-picture,28rem)";

/** A lesson's picture as its visitors see it: the part of it, and what they press. */
function Shown({
  children,
  picture: { frame, height, ring, width },
}: {
  children: (file: { className: string; style: React.CSSProperties }) => React.ReactNode;
  picture: ScreenPicture & { height: number; width: number };
}) {
  const shown = frame ?? WHOLE_PICTURE;
  const ratio = (width * shown.width) / (height * shown.height);

  return (
    <div
      className="bg-muted/40 relative w-full overflow-hidden rounded-xl border"
      style={{ aspectRatio: ratio, maxWidth: `calc(${HEIGHT} * ${String(ratio)})` }}
    >
      {children({ className: "absolute max-w-none", style: placePicture(shown) })}
      {ring && (
        <span
          aria-hidden="true"
          className="border-viz-accent absolute rounded-lg border-2"
          style={placeRing({ area: ring, frame: shown })}
        />
      )}
    </div>
  );
}

/**
 * A lesson's picture as its visitors see it. One that moves has its still beside it: people who
 * asked for less motion see that one, and so does the lesson's cover.
 */
export function ReviewedPicture({ picture }: { picture: ScreenPicture }) {
  const { alt, clipUrl, height, url, width } = picture;
  const description = alt ?? "";

  if (!height || !width) {
    // oxlint-disable-next-line nextjs/no-img-element -- A stored lesson picture, already sized; the package has no Next.js.
    return <img alt={description} className="w-full rounded-xl border" src={url} />;
  }

  const sized = { ...picture, height, width };

  const still = (
    <Shown picture={sized}>
      {(file) => (
        // oxlint-disable-next-line nextjs/no-img-element -- The same.
        <img {...file} alt={description} src={url} />
      )}
    </Shown>
  );

  return clipUrl ? (
    <div className="grid grid-cols-2 items-start gap-2">
      {still}
      <Shown picture={sized}>
        {(file) => (
          <video {...file} aria-label={description} autoPlay loop muted playsInline src={clipUrl} />
        )}
      </Shown>
    </div>
  ) : (
    still
  );
}
