import { ClipPlayer } from "@/components/clip-player";
import { StateMark } from "@/components/state-mark";
import { type ContentFixDetail } from "@/data/content-fixes/get-content-fix";
import { type StoredChange } from "@zoonk/core/content-fixes/contract";
import { iconMediaKey, stepMarksKey } from "@zoonk/core/content-fixes/media-schema";
import Image from "next/image";
import { CheckAgainButton } from "./check-again-button";
import { type MediaItem, PICTURE_HEIGHT, PICTURE_WIDTH } from "./content-fix-media-item";
import { RetryMediaForm } from "./retry-media-form";

function restoredClipOf(change: StoredChange) {
  if (change.op === "restoreClip") {
    return { clip: change.after, label: `Puts back the clip of “${change.text}” it had before.` };
  }

  if (!("clip" in change) || !change.clip?.after) {
    return null;
  }

  const { after, before } = change.clip;

  return after.audioUrl && after.audioUrl === before.audioUrl
    ? { clip: after, label: "Keeps the clip it has. Check it says the new text." }
    : { clip: after, label: "Puts back the clip it had before." };
}

export function RestoredClip({ change }: { change: StoredChange }) {
  const restored = restoredClipOf(change);

  if (!restored) {
    return null;
  }

  return (
    <div className="flex flex-col gap-1">
      <p className="text-sm">{restored.label}</p>
      {restored.clip.audioUrl && <ClipPlayer url={restored.clip.audioUrl} />}
    </div>
  );
}

const IDEA_ICON_SIZE = 96;

function mediaLabel(need: MediaItem["need"]): string {
  switch (need.kind) {
    case "clip":
      return `Clip of “${need.text}”`;
    case "picture":
      return need.alt ?? need.request;
    case "icon":
      return need.need.name;
    case "ideaIcon":
      return need.ideas[need.index]?.text ?? "";
    case "marks":
      return "The example box and underline";
    default:
      return need satisfies never;
  }
}

function MediaPreview({ item: { need, result } }: { item: MediaItem }) {
  const label = mediaLabel(need);

  if (result === null) {
    return (
      <StateMark state="running">
        {need.kind === "clip" ? `Recording a clip of “${need.text}”` : `Preparing ${label}`}
      </StateMark>
    );
  }

  if (result === "failed") {
    return (
      <StateMark state="failed">
        {need.kind === "clip"
          ? `Couldn't record a clip of “${need.text}”`
          : `Couldn't prepare ${label}`}
      </StateMark>
    );
  }

  if (result.kind === "marks" || !result.url) {
    return null;
  }

  return (
    <div className="flex flex-col gap-1">
      <span className="text-muted-foreground text-xs">{label}</span>
      {result.kind === "clip" ? (
        <ClipPlayer url={result.url} />
      ) : (
        <Image
          alt={label}
          className="h-auto max-w-full"
          height={result.kind === "picture" ? PICTURE_HEIGHT : IDEA_ICON_SIZE}
          src={result.url}
          unoptimized
          width={result.kind === "picture" ? PICTURE_WIDTH : IDEA_ICON_SIZE}
        />
      )}
    </div>
  );
}

/**
 * Media a change shows in place: a screen's picture, a word's clip, an idea's icon, an icon drawn
 * again, a screen's example box and underline.
 */
function shownInPlace(changes: ContentFixDetail["changes"]): Set<string> {
  return new Set(
    changes.flatMap((change) => {
      if (change.model === "Lesson" && change.op === "setScreens") {
        return (change.mediaLinks ?? []).map((link) => link.key);
      }

      if (change.op === "redraw") {
        return [iconMediaKey(change.id)];
      }

      return change.model === "Step" && change.op === "set" ? [stepMarksKey(change.id)] : [];
    }),
  );
}

/** Failed media is made again only once nothing else is still being made. */
export function canRetryMedia(media: readonly MediaItem[]): boolean {
  return (
    media.some((item) => item.result === "failed") && media.every((item) => item.result !== null)
  );
}

/** `retry` shows Try again here; a fix's own page offers it in the bar's note instead. */
export function ContentFixMedia({
  fix,
  retry = true,
}: {
  fix: Pick<ContentFixDetail, "changes" | "id" | "media">;
  retry?: boolean;
}) {
  const inPlace = shownInPlace(fix.changes);
  const media = fix.media.filter((item) => !inPlace.has(item.need.key));
  const pending = media.some((item) => item.result === null);
  const retrying = retry && canRetryMedia(fix.media);

  if (media.length === 0 && !retrying) {
    return null;
  }

  return (
    <div className="flex flex-col items-start gap-2 text-sm">
      {media.map((item) => (
        <MediaPreview item={item} key={item.need.key} />
      ))}
      {pending && <CheckAgainButton />}
      {retrying && <RetryMediaForm fixId={fix.id} />}
    </div>
  );
}

const MEDIA_WORDS: Record<MediaItem["need"]["kind"], { one: string; many: string; verb: string }> =
  {
    clip: { many: "clips", one: "clip", verb: "record" },
    icon: { many: "icons", one: "icon", verb: "draw" },
    ideaIcon: { many: "icons", one: "icon", verb: "draw" },
    marks: { many: "screens' examples", one: "screen's example", verb: "mark" },
    picture: { many: "pictures", one: "picture", verb: "draw" },
  };

/** "draw 1 picture and 1 icon, record 2 clips": the media still owed, said once per verb. */
function mediaInWords(items: readonly MediaItem[], verb: (base: string) => string): string {
  const counted = (["picture", "ideaIcon", "icon", "clip", "marks"] as const).flatMap((kind) => {
    const count = items
      .filter((item) => item.need.kind === kind)
      .reduce((sum, item) => sum + (item.need.kind === "marks" ? item.need.screens.length : 1), 0);

    const words = MEDIA_WORDS[kind];

    return count > 0
      ? [{ verb: words.verb, what: `${String(count)} ${count === 1 ? words.one : words.many}` }]
      : [];
  });

  const phrase = [...new Set(counted.map((entry) => entry.verb))]
    .map((base) => {
      const things = counted.filter((entry) => entry.verb === base).map((entry) => entry.what);
      return `${verb(base)} ${things.join(" and ")}`;
    })
    .join(", ");

  return phrase.charAt(0).toUpperCase() + phrase.slice(1);
}

const VERB_ING: Record<string, string> = { draw: "drawing", mark: "marking", record: "recording" };

/** A wrapped line starts under the words, past the state's mark and its gap. */
const HANGING_LINE_CLASS = "ps-[calc(1em+0.375rem)] -indent-[calc(1em+0.375rem)]";

/**
 * Why approving waits, said above the bar while a fix's media is made at proposal time, or
 * the way to make it again when making it failed.
 */
export function MediaWaitingNote({ fixId, media }: { fixId: string; media: readonly MediaItem[] }) {
  const failed = media.filter((item) => item.result === "failed");
  const pending = media.filter((item) => item.result === null);

  if (failed.length > 0) {
    return (
      <div className={HANGING_LINE_CLASS}>
        <StateMark state="failed">{mediaInWords(failed, (verb) => `couldn't ${verb}`)}</StateMark>
        <span className="text-muted-foreground">.</span>{" "}
        {canRetryMedia(media) ? (
          <RetryMediaForm fixId={fixId} look="link" />
        ) : (
          <span className="text-muted-foreground">You can try again once the rest is ready.</span>
        )}
      </div>
    );
  }

  return (
    <p className={HANGING_LINE_CLASS}>
      <StateMark state="running">
        {pending.length > 0
          ? mediaInWords(pending, (verb) => VERB_ING[verb] ?? verb)
          : "Preparing its media"}
      </StateMark>
      <span className="text-muted-foreground">
        . You can approve once {pending.length > 1 ? "they're" : "it's"} ready.
      </span>
    </p>
  );
}
