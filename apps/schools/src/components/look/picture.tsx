import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { type PictureKind, getKindPicture, getSubjectPicture } from "./kind-stickers";

const SIZE = 96;

type PictureProps = { className?: string; size?: number };

/** What's neither a lesson nor a topic, by its kind. */
export function KindPicture({ kind, size = SIZE, ...props }: PictureProps & { kind: PictureKind }) {
  return <LessonPicture picture={getKindPicture(kind)} size={size} {...props} />;
}

export function SubjectPicture({
  languages,
  size = SIZE,
  subjectKey,
  ...props
}: PictureProps & Parameters<typeof getSubjectPicture>[0]) {
  return (
    <LessonPicture picture={getSubjectPicture({ languages, subjectKey })} size={size} {...props} />
  );
}

/** A lesson or a topic by its own picture, or its subject's while it has none. A line drawing isn't written yet. */
export function TopicPicture({
  isWritten = true,
  languages,
  picture,
  size = SIZE,
  subjectKey,
  ...props
}: PictureProps &
  Parameters<typeof getSubjectPicture>[0] & { isWritten?: boolean; picture: LessonIcon | null }) {
  return (
    <LessonPicture
      drawn={!isWritten}
      picture={picture ?? getSubjectPicture({ languages, subjectKey })}
      size={size}
      {...props}
    />
  );
}
