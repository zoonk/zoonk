import { type ScreenPicture } from "@zoonk/core/brands/changes/get-brand-change-review";
import { WHOLE_PICTURE, placePicture, placeRing } from "@zoonk/player/lesson/_utils/picture-place";

/** The most of a screen one takes, so a phone's tall picture is read whole; less where many are read together. */
const HEIGHT = "var(--review-picture,28rem)";

/** A lesson's picture as its visitors see it: the part of it, what they press, and moving when it moves. */
export function ReviewedPicture({
  picture: { alt, clipUrl, frame, height, ring, url, width },
}: {
  picture: ScreenPicture;
}) {
  const shown = frame ?? WHOLE_PICTURE;
  const description = alt ?? "";

  if (!height || !width) {
    // oxlint-disable-next-line nextjs/no-img-element -- A stored lesson picture, already sized; the package has no Next.js.
    return <img alt={description} className="w-full rounded-xl border" src={url} />;
  }

  const ratio = (width * shown.width) / (height * shown.height);

  const file = { className: "absolute max-w-none", style: placePicture(shown) };

  return (
    <div
      className="bg-muted/40 relative w-full overflow-hidden rounded-xl border"
      style={{ aspectRatio: ratio, maxWidth: `calc(${HEIGHT} * ${String(ratio)})` }}
    >
      {clipUrl ? (
        <video
          {...file}
          aria-label={description}
          autoPlay
          loop
          muted
          playsInline
          poster={url}
          src={clipUrl}
        />
      ) : (
        // oxlint-disable-next-line nextjs/no-img-element -- The same.
        <img {...file} alt={description} src={url} />
      )}
      {ring && (
        <span
          aria-hidden="true"
          className="absolute rounded-lg border-3 border-(--viz-accent)"
          style={placeRing({ area: ring, frame: shown })}
        />
      )}
    </div>
  );
}
