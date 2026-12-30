"use client";

import { findDraftProblems } from "@zoonk/core/brands/lesson-drafts/draft-problems";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { usePublish } from "../changes/use-publish";
import { END } from "./lesson-strip";
import { usePageLessonActions } from "./page-lesson-actions";
import { type WrittenDraft } from "./use-saved-draft";

export type Published = { isNew: boolean; lessonId: string };

/** Puts the lesson on the page, or says where it isn't finished. */
export function useDraftPublish({
  id,
  onMissing,
  onPublished,
  written: { draft, flush },
}: {
  id: string;
  /** Takes someone to the first place something is missing. */
  onMissing: (place: string) => void;
  onPublished: (published: Published) => void;
  written: WrittenDraft;
}) {
  const t = useExtracted();
  const actions = usePageLessonActions();
  const { publish, publishing } = usePublish(actions);
  const [isAsked, setIsAsked] = useState(false);
  const problems = findDraftProblems(draft);

  function press({ isNew }: { isNew: boolean }) {
    const [first] = problems;

    if (first) {
      setIsAsked(true);

      if (first.screenId ?? first.field.startsWith("action")) {
        onMissing(first.screenId ?? END);
      }

      return;
    }

    const gone: { lessonId?: string } = {};

    publish({
      message: isNew ? t("It’s on your page") : t("The lesson is updated"),
      onPublished: () => {
        onPublished({ isNew, lessonId: gone.lessonId ?? id });

        if (!isNew) {
          void flush(true);
        }
      },
      // What's live has the old words again, and so does the page.
      onUndone: () => {
        if (!isNew) {
          void flush(true);
        }
      },
      save: async () => {
        if (!(await flush())) {
          return { status: "invalid" };
        }

        const answer = await actions.publish(id);
        gone.lessonId = answer.lessonId;
        return answer;
      },
    });
  }

  return { isAsked, press, problems, publishing };
}
