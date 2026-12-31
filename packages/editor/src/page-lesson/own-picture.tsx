import { type CoverPicture } from "@zoonk/core/brands/lessons/company-course";
import { cropToRatio, placePicture } from "@zoonk/player/lesson/_utils/picture-place";
import { cn } from "@zoonk/ui/lib/utils";
import { WHOLE } from "./areas";

/** The lesson's own picture as the page shows it, on this device before our servers have it. */
export function OwnPicture({
  className,
  picture: { frame, height, url, width },
}: {
  className?: string;
  picture: CoverPicture;
}) {
  const size = height && width ? { height, width } : null;
  const shown = size && cropToRatio({ frame: frame ?? WHOLE, ratio: 1, size });

  return (
    <span
      className={cn(
        "bg-muted/40 relative block aspect-square overflow-hidden rounded-lg border",
        className,
      )}
    >
      {shown && (
        // oxlint-disable-next-line next/no-img-element -- A private picture, or one still on this device.
        <img
          alt=""
          className="absolute max-w-none"
          draggable={false}
          src={url}
          style={placePicture(shown)}
        />
      )}
    </span>
  );
}
