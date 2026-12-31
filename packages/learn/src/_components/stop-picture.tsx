import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { TricksterFace } from "@zoonk/ui/components/trickster-face";
import { KindIcon, type LearnKind } from "./kind-tile";
import { LessonPicture } from "./lesson-picture";

/**
 * A stop in a list, in the room its row gives it: a lesson by its picture, and what isn't one, such
 * as a set to play, by its own mark.
 */
export function StopPicture({
  kind,
  ...lesson
}: {
  /** A lesson as a line drawing, while it waits its turn. */
  drawn?: boolean;
  kind: LearnKind;
  picture: LessonIcon | null;
  size: number;
  sizes?: string;
}) {
  if (kind === "lesson") {
    return <LessonPicture className="size-full" {...lesson} />;
  }

  return kind === "challenge" ? (
    <TricksterFace className="size-full p-0.5" />
  ) : (
    <KindIcon className="size-1/2" kind={kind} />
  );
}
