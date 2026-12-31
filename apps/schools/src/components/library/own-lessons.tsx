"use client";

import { getItemPath } from "@/lib/library-paths";
import { getShowLessonPath } from "@/lib/school-paths";
import { askOwnLessonAgainAction } from "@/lib/teacher-file-actions";
import { useChange } from "@/lib/use-change";
import { useLookAgain } from "@/lib/use-look-again";
import { type OwnLibraryLesson } from "@zoonk/core/schools/library/own-library-lessons";
import { PictureCard, PictureCards } from "@zoonk/learn/_components/picture-card";
import { LockIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { getKindPicture } from "../look/kind-stickers";

/** The lesson, or its topic's page, which lists several. Null for what no class of theirs could have. */
function getHref({ itemId, lessonId, state, track }: OwnLibraryLesson): string | null {
  if (state !== "ready" || !track) {
    return null;
  }

  const { classId, classSubjectId: subjectId } = track;

  if (lessonId) {
    return getShowLessonPath({ classId, lessonId, subjectId });
  }

  return itemId && getItemPath({ itemId, subjectId });
}

const CARD_STATES = {
  needsPlan: "waiting",
  ready: "ready",
  stopped: "waiting",
  writing: "making",
} as const;

function OwnLesson({ lesson }: { lesson: OwnLibraryLesson }) {
  const t = useExtracted();
  const { change } = useChange();
  const { id, isShared, picture, state, title, track } = lesson;
  const href = getHref(lesson);
  const mayAskAgain = state === "stopped" && track && !isShared;

  const lines = {
    needsPlan: t({
      description: "A lesson from a teacher's own file waits until the school picks a plan.",
      message: "Waits for your school’s plan",
    }),
    ready: track?.className,
    stopped: mayAskAgain ? t("Try again") : t("We couldn’t make it"),
    writing: t({ description: "A lesson that isn't ready yet.", message: "Being made" }),
  };

  const again = mayAskAgain && {
    onClick: () => change(() => askOwnLessonAgainAction(track.classSubjectId, id)),
  };

  return (
    <PictureCard
      mark={
        !isShared && (
          <LockIcon
            aria-label={t({
              description: "A lesson nobody outside the teacher's school can see.",
              message: "Only at your school",
            })}
            className="text-muted-foreground size-4"
            role="img"
          />
        )
      }
      open={href ? { href } : again || undefined}
      picture={picture ?? getKindPicture("lesson")}
      state={CARD_STATES[state]}
      title={title}
    >
      {lines[state]}
    </PictureCard>
  );
}

/** Lessons made from what a teacher typed or brought, looked at again while one of them is being made. */
export function OwnLessons({ lessons }: { lessons: readonly OwnLibraryLesson[] }) {
  useLookAgain(lessons.some(({ state }) => state === "writing"));

  return (
    <PictureCards>
      {lessons.map((lesson) => (
        <OwnLesson key={lesson.id} lesson={lesson} />
      ))}
    </PictureCards>
  );
}
