"use client";

import { getItemPath, getShowLessonPath } from "@/lib/school-paths";
import { askOwnLessonAgainAction } from "@/lib/teacher-file-actions";
import { useChange } from "@/lib/use-change";
import { useLookAgain } from "@/lib/use-look-again";
import { type OwnLibraryLesson } from "@zoonk/core/schools/library/own-library-lessons";
import {
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { Button } from "@zoonk/ui/components/button";
import { BookOpenIcon, LockIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** Why there's nothing to open. */
function useWhyNot(state: OwnLibraryLesson["state"]): string | null {
  const t = useExtracted();

  switch (state) {
    case "needsPlan":
      return t({
        description: "A lesson from a teacher's own file waits until the school picks a plan.",
        message: "Waits for your school’s plan",
      });
    case "ready":
      return null;
    case "stopped":
      return t({
        description: "Writing a lesson a teacher asked for failed.",
        message: "We couldn’t write it",
      });
    case "writing":
      return t({ description: "A lesson that isn't ready yet.", message: "Being written" });
    default:
      return state satisfies never;
  }
}

/** The lesson, or its official item's page, which lists several. Null for what no class of theirs could have. */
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

/** What a teacher's file asked for. While it's being written there's nothing to open. */
function OwnLessonRow({ lesson }: { lesson: OwnLibraryLesson }) {
  const { isShared, state, title, track } = lesson;
  const t = useExtracted();
  const { change, pending } = useChange();
  const why = useWhyNot(state);

  const href = getHref(lesson);

  const inside = (
    <>
      <ListRowIcon>
        <BookOpenIcon />
      </ListRowIcon>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle className="line-clamp-2">{title}</ListRowTitle>
          {why && state !== "writing" && <ListRowDescription>{why}</ListRowDescription>}
        </ListRowContent>
        {(state === "writing" || !isShared) && (
          <ListRowTrailing className="font-sans">
            {state === "writing" && why}
            {!isShared && (
              <LockIcon
                aria-label={t({
                  description: "A lesson nobody outside the teacher's school can see.",
                  message: "Only at your school",
                })}
                className="size-4"
                role="img"
              />
            )}
          </ListRowTrailing>
        )}
      </ListRowBody>
    </>
  );

  if (href) {
    return <ListRowLink href={href}>{inside}</ListRowLink>;
  }

  return (
    <ListRow>
      {inside}
      {state === "stopped" && track && !isShared && (
        <Button
          busy={pending}
          className="self-center"
          onClick={() => change(() => askOwnLessonAgainAction(track.classSubjectId, lesson.id))}
          size="sm"
          variant="outline"
        >
          {t("Try again")}
        </Button>
      )}
    </ListRow>
  );
}

/** Everything asked for from a teacher's file, looked at again while one of them is being written. */
export function OwnLessonList({ lessons }: { lessons: readonly OwnLibraryLesson[] }) {
  useLookAgain(lessons.some(({ state }) => state === "writing"));

  return (
    <ListGroup as="ul">
      {lessons.map((lesson) => (
        <li key={lesson.id}>
          <OwnLessonRow lesson={lesson} />
        </li>
      ))}
    </ListGroup>
  );
}
