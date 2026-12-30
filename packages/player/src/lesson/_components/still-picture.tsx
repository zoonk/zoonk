import { type PictureArea } from "@zoonk/core/library/steps/contract/product-screen-schemas";
import { cn } from "@zoonk/ui/lib/utils";
import { OWN_FILES_WEB_PATH, getPrivateBlobPathname, toOwnFileUrl } from "@zoonk/utils/user-blobs";
import Image from "next/image";
import { WHOLE_PICTURE, cropToRatio, placeInFrame, placePicture } from "../_utils/picture-place";

type Still = {
  frame: PictureArea | null;
  height: number | null;
  url: string;
  width: number | null;
};

/** How wide the box is drawn, in CSS pixels, up to where the screen gets wide and from there on. */
type StillWidths = { computer: number; phone: number | "screen" };

/** A card's shape, which a picture is cut to unless its place needs another. */
const CARD_RATIO = 3 / 2;

/** The part shown fills the box, so the whole picture is asked for that much larger. */
function getSizes({ computer, phone }: StillWidths, shown: number): string {
  const onPhone =
    phone === "screen"
      ? `${String(Math.round(100 / shown))}vw`
      : `${String(Math.round(phone / shown))}px`;

  return `(max-width: 640px) ${onPhone}, ${String(Math.round(computer / shown))}px`;
}

/**
 * A lesson's real picture away from its screen: on a card, cut to `ratio`, or `isWhole`, with all its
 * screen shows of it, for reading and print.
 */
export function StillPicture({
  alt = "",
  className,
  isMain = false,
  isWhole = false,
  picture: { frame, height, url, width },
  ratio: cardRatio = CARD_RATIO,
  ring,
  widths,
}: {
  /** Left out where the words beside it already say it. */
  alt?: string;
  className?: string;
  /** The page's first picture, loaded ahead of the others. */
  isMain?: boolean;
  isWhole?: boolean;
  picture: Still;
  /** Its width over its height. */
  ratio?: number;
  ring?: PictureArea;
  widths: StillWidths;
}) {
  const size = height && width ? { height, width } : null;
  const part = frame ?? WHOLE_PICTURE;

  const ratio =
    isWhole && size ? (part.width * size.width) / (part.height * size.height) : cardRatio;

  const shown = size && cropToRatio({ frame: part, ratio, size });

  const image = {
    fetchPriority: isMain ? ("high" as const) : ("low" as const),
    loading: isMain ? ("eager" as const) : ("lazy" as const),
    sizes: getSizes(widths, shown?.width ?? 1),
    src: toOwnFileUrl({ baseUrl: OWN_FILES_WEB_PATH, url }),
    unoptimized: getPrivateBlobPathname(url) !== null,
  };

  return (
    <span
      className={cn(
        "bg-muted/40 relative block shrink-0 overflow-hidden rounded-xl border",
        className,
      )}
      data-slot="still-picture"
      style={{ aspectRatio: ratio }}
    >
      {size && shown ? (
        <Image
          {...image}
          {...size}
          alt={alt}
          className="absolute max-w-none"
          style={placePicture(shown)}
        />
      ) : (
        <Image {...image} alt={alt} className="object-cover object-top" fill />
      )}
      {ring && shown && (
        <span
          className="absolute rounded-lg border-2"
          style={{
            ...placeInFrame({ area: ring, frame: shown }),
            borderColor: "var(--viz-accent)",
          }}
        />
      )}
    </span>
  );
}
