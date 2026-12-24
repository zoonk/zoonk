"use client";

import { getShowLessonPath } from "@/lib/school-paths";
import { askOwnLessonAgainAction } from "@/lib/teacher-file-actions";
import { useChange } from "@/lib/use-change";
import { useLookAgain } from "@/lib/use-look-again";
import { type OwnLibraryLesson } from "@zoonk/core/schools/library/get-library";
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
import { BookOpenIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** Why there's nothing to open. */
function useWhyNot(state: OwnLibraryLesson["state"]): string | null {
  const t = useExtracted();

  switch (state) {
    case "noneLeft":
      return t({
        description: "A lesson waits because the school's plan has no new lessons left this year.",
        message: "No new lessons left this year",
      });
    case "ready":
      return null;
    case "stopped":
      return t({
        description: "Writing a lesson from a teacher's own file failed.",
        message: "We couldn’t write it",
      });
    case "writing":
      return t({ description: "A lesson that isn't ready yet.", message: "Being written" });
    default:
      return state satisfies never;
  }
}

/** A lesson only this school has. While it's being written there's nothing to open. */
function OwnLessonRow({ lesson: { id, state, title, track } }: { lesson: OwnLibraryLesson }) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const why = useWhyNot(state);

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
        {state === "writing" && <ListRowTrailing className="font-sans">{why}</ListRowTrailing>}
      </ListRowBody>
    </>
  );

  if (state === "ready" && track) {
    return (
      <ListRowLink
        href={getShowLessonPath({
          classId: track.classId,
          lessonId: id,
          subjectId: track.classSubjectId,
        })}
      >
        {inside}
      </ListRowLink>
    );
  }

  return (
    <ListRow>
      {inside}
      {state === "stopped" && track && (
        <Button
          busy={pending}
          className="self-center"
          onClick={() => change(() => askOwnLessonAgainAction(track.classSubjectId, id))}
          size="sm"
          variant="outline"
        >
          {t("Try again")}
        </Button>
      )}
    </ListRow>
  );
}

/** Every lesson of the school's own, looked at again while one of them is being written. */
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
