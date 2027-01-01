"use client";

import { type DraftProblem } from "@zoonk/core/brands/lesson-drafts/draft-problem";
import { findDraftProblems } from "@zoonk/core/brands/lesson-drafts/draft-problems";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { usePublish } from "../changes/use-publish";
import { usePageLessonActions } from "./page-lesson-actions";
import { type WrittenDraft } from "./use-saved-draft";

export type Published = { isNew: boolean; lessonId: string };

export function useDraftPublish({
  hasCover,
  id,
  onMissing,
  onPublished,
  written: { draft, flush },
}: {
  /** It stands on the page by itself, under a cover of its own. */
  hasCover: boolean;
  id: string;
  onMissing: (problem: DraftProblem) => void;
  onPublished: (published: Published) => void;
  written: WrittenDraft;
}) {
  const t = useExtracted();
  const actions = usePageLessonActions();
  const { publish, publishing } = usePublish(actions);
  const [isAsked, setIsAsked] = useState(false);
  const problems = findDraftProblems(draft, { hasCover });

  /** Goes to the first thing it lacks and says what. False when it lacks nothing. */
  function askMissing(): boolean {
    const [first] = problems;

    if (first) {
      setIsAsked(true);
      onMissing(first);
    }

    return first !== undefined;
  }

  function press({ isNew }: { isNew: boolean }) {
    if (askMissing()) {
      return;
    }

    const gone: { lessonId?: string } = {};

    publish({
      // A new lesson opens on where it is and how to share it.
      message: isNew ? undefined : t("The lesson is updated"),
      onPublished: () => {
        onPublished({ isNew, lessonId: gone.lessonId ?? id });

        if (!isNew) {
          void flush(true);
        }
      },
      // A colleague may have saved something since, which comes into view before the next press.
      onRefused: () => void flush(true),
      // What's live has the old words again, and so does the page.
      onUndone: () => void flush(true),
      save: async () => {
        const saved = await flush();

        if (!saved) {
          return { status: "invalid" };
        }

        const answer = await actions.publish({ draft: saved, id });
        gone.lessonId = answer.lessonId;
        return answer;
      },
    });
  }

  return { askMissing, isAsked, press, problems, publishing };
}
