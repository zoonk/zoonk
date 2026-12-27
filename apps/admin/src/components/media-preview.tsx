import { ClipPlayer } from "@/components/clip-player";
import { type MediaAsset } from "@zoonk/db";
import { cn } from "@zoonk/ui/lib/utils";
import { getPrivateBlobPathname } from "@zoonk/utils/user-blobs";
import { AudioLinesIcon, LockIcon } from "lucide-react";
import Image from "next/image";

const DEFAULT_WIDTH = 1024;
const DEFAULT_HEIGHT = 1280;

type PreviewAsset = Pick<MediaAsset, "height" | "kind" | "url" | "width">;

/** Every lesson picture is 4 by 5 and every mind map square; a card that holds no picture keeps its shape. */
export type PictureShape = "portrait" | "square";

export const PICTURE_SHAPE_CLASS: Record<PictureShape, string> = {
  portrait: "aspect-4/5",
  square: "aspect-square",
};

const CARD_CLASS = "bg-muted w-full rounded-lg border";

function MediaTile({
  children,
  icon,
  shape,
}: {
  children: string;
  icon: React.ReactNode;
  shape: PictureShape;
}) {
  return (
    <span
      className={cn(
        CARD_CLASS,
        PICTURE_SHAPE_CLASS[shape],
        "text-muted-foreground flex flex-col items-center justify-center gap-2 text-xs [&>svg]:size-6",
      )}
    >
      {icon}
      {children}
    </span>
  );
}

/**
 * An asset as staff see it: `card` in the gallery, `full` on its own page, where a clip plays.
 * Unoptimized, since assets can live on any host the generator wrote to.
 */
export function MediaPreview({
  alt = "",
  asset,
  className,
  shape = "portrait",
  size,
}: {
  /** Only where no title beside the picture names it. */
  alt?: string;
  asset: PreviewAsset;
  className?: string;
  shape?: PictureShape;
  size: "card" | "full";
}) {
  const isCard = size === "card";

  if (asset.kind === "audio") {
    return isCard ? (
      <MediaTile icon={<AudioLinesIcon aria-hidden="true" />} shape={shape}>
        Audio
      </MediaTile>
    ) : (
      <ClipPlayer url={asset.url} />
    );
  }

  // A picture made from a learner's own material is theirs, readable only with their session.
  if (getPrivateBlobPathname(asset.url)) {
    return isCard ? (
      <MediaTile icon={<LockIcon aria-hidden="true" />} shape={shape}>
        Private
      </MediaTile>
    ) : (
      <p className="text-muted-foreground text-sm">
        This picture belongs to one learner and isn&apos;t shown.
      </p>
    );
  }

  return (
    <Image
      alt={alt}
      className={cn(
        isCard
          ? [CARD_CLASS, PICTURE_SHAPE_CLASS[shape], "object-cover"]
          : "h-auto max-h-128 w-auto max-w-full rounded-xl border object-contain",
        className,
      )}
      height={asset.height ?? DEFAULT_HEIGHT}
      src={asset.url}
      unoptimized
      width={asset.width ?? DEFAULT_WIDTH}
    />
  );
}
