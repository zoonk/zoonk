import { ClipPlayer } from "@/components/clip-player";
import { textOf } from "@/components/content-words";
import { StateMark } from "@/components/state-mark";
import { type ContentFixDetail } from "@/data/content-fixes/get-content-fix";
import { getStepImageRequest } from "@zoonk/core/library/media/_utils/step-image-request";
import Image from "next/image";
import Link from "next/link";
import { CheckAgainButton } from "./check-again-button";
import { type ScreenContext } from "./content-fix-screen-row";
import { type SnapshotScreen } from "./screen-list";

export type MediaItem = ContentFixDetail["media"][number];
export type ReviewPictures = ContentFixDetail["pictures"];

export const PICTURE_HEIGHT = 360;
export const PICTURE_WIDTH = 480;
const ICON_SIZE = 40;

export function ReviewClip({
  audioUrl,
  item,
  text,
}: {
  audioUrl: string | null;
  item?: MediaItem;
  text: string;
}) {
  if (item?.result === null) {
    return <StateMark state="running">Recording a clip of “{text}”</StateMark>;
  }

  if (item?.result === "failed") {
    return <StateMark state="failed">Couldn&apos;t record a clip of “{text}”</StateMark>;
  }

  const url = item?.result.kind === "clip" ? item.result.url : audioUrl;

  if (!url) {
    return null;
  }

  return (
    <div className="flex flex-col gap-1">
      <span className="text-muted-foreground text-xs">
        {item ? `New clip of “${text}”` : "Clip already in the Library"}
      </span>
      <ClipPlayer url={url} />
    </div>
  );
}

function ReviewPicture({ alt, url }: { alt: string; url: string }) {
  return (
    <Image
      alt={alt}
      className="h-auto w-full max-w-xs rounded-xl border"
      height={PICTURE_HEIGHT}
      src={url}
      unoptimized
      width={PICTURE_WIDTH}
    />
  );
}

/** A picture already in the Library, drawn in place; it opens the picture's own page. */
export function LibraryPicture({
  alt,
  mediaAssetId,
  pictures,
}: {
  /** What the screen tells learners who can't see the picture, which the player reads too. */
  alt?: string;
  mediaAssetId: string;
  pictures: ReviewPictures;
}) {
  const asset = pictures.get(mediaAssetId);

  if (!asset) {
    return null;
  }

  return (
    <Link className="w-fit rounded-xl" href={`/media/${mediaAssetId}`}>
      <ReviewPicture alt={alt ?? asset.alt ?? "Picture"} url={asset.url} />
    </Link>
  );
}

/** A new screen's picture: drawn at proposal time, so the reviewer sees it before approving. */
function ScreenPicture({ item }: { item: MediaItem }) {
  const { need, problems, result } = item;
  const request = need.kind === "picture" ? need.request : null;

  return (
    <div className="flex flex-col gap-2">
      {result && result !== "failed" && result.kind === "picture" ? (
        <ReviewPicture
          alt={need.kind === "picture" ? (need.alt ?? need.request) : ""}
          url={result.url}
        />
      ) : (
        <div className="bg-muted/50 flex aspect-4/3 w-full max-w-xs flex-col items-center justify-center gap-3 rounded-xl border text-sm">
          {result === "failed" ? (
            <StateMark state="failed">Couldn&apos;t draw the picture</StateMark>
          ) : (
            <>
              <StateMark state="running">Drawing the picture</StateMark>
              <CheckAgainButton />
            </>
          )}
        </div>
      )}
      {problems && problems.length > 0 && <p className="text-xs">Problem: {problems.join(" ")}</p>}
      {request && <p className="text-muted-foreground text-xs">Picture asked for: {request}</p>}
    </div>
  );
}

/** A new idea's icon, drawn at proposal time like the other media. */
export function IdeaIcon({ item }: { item: MediaItem }) {
  const { result } = item;

  if (result === null) {
    return <StateMark state="running">Drawing an icon for this idea</StateMark>;
  }

  if (result === "failed") {
    return <StateMark state="failed">Couldn&apos;t draw an icon for this idea</StateMark>;
  }

  if (result.kind !== "ideaIcon") {
    return null;
  }

  return (
    <span className="flex items-center gap-3">
      <Image
        alt=""
        className="size-10 shrink-0 rounded-md"
        height={ICON_SIZE}
        src={result.url}
        unoptimized
        width={ICON_SIZE}
      />
      New icon for this idea
    </span>
  );
}

/** A proposed screen's own picture and alphabet clip, or a link to the picture it keeps. */
export function ScreenAttachments({
  context,
  proposed,
  screen,
}: {
  context: ScreenContext;
  proposed?: boolean;
  screen: SnapshotScreen;
}) {
  const links = proposed ? context.change.mediaLinks : undefined;

  const picture = links?.find(
    (link) => link.target === "picture" && link.position === screen.position,
  );

  const clip = links?.find(
    (link) => link.target === "alphabet" && link.position === screen.position,
  );

  const pictureItem = picture ? context.media.get(picture.key) : undefined;
  const clipItem = clip ? context.media.get(clip.key) : undefined;

  return (
    <>
      {pictureItem ? <ScreenPicture item={pictureItem} /> : null}
      {!pictureItem && screen.mediaAssetId ? (
        <LibraryPicture
          alt={getStepImageRequest(screen)?.alt}
          mediaAssetId={screen.mediaAssetId}
          pictures={context.pictures}
        />
      ) : null}
      {screen.kind === "alphabet" && (
        <ReviewClip
          audioUrl={textOf(screen.content.audioUrl)}
          item={clipItem}
          text={textOf(screen.content.audioText) ?? ""}
        />
      )}
    </>
  );
}
