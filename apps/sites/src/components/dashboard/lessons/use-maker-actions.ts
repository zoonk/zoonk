"use client";

import { attachPicture } from "@/lib/dashboard/attach-picture";
import { publishLessonDraftAction, saveLessonDraftAction } from "@/lib/dashboard/lesson-actions";
import { type PageLessonActions } from "@zoonk/editor/page-lesson/page-lesson-actions";
import { noteAppWrite } from "@zoonk/learner-web/lib/http/app-write-ledger";
import { useMemo } from "react";
import { useChangeActions } from "../dashboard-context";

/** What the maker asks of this app's server. */
export function useMakerActions() {
  const changes = useChangeActions();

  return useMemo<PageLessonActions>(
    () => ({
      ...changes,
      attach: attachPicture,
      publish: publishLessonDraftAction,
      save: (input) => noteAppWrite(saveLessonDraftAction(input)),
    }),
    [changes],
  );
}
