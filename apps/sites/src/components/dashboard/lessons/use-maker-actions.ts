"use client";

import { attachPicture } from "@/lib/dashboard/attach-picture";
import {
  publishLessonDraftAction,
  saveLessonDraftAction,
  startLessonDraftAction,
} from "@/lib/dashboard/lesson-actions";
import { type LessonDraft } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { type PageLessonActions } from "@zoonk/editor/page-lesson/page-lesson-actions";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { noteAppWrite } from "@zoonk/learner-web/lib/http/app-write-ledger";
import { useMemo, useRef } from "react";
import { useChangeActions } from "../dashboard-context";

type Made = { batchId: string; draft: LessonDraft };

/**
 * What the maker asks of this app's server. Undoing a new lesson's first publish takes it off the
 * page, so what it said comes back as a draft instead of being gone.
 */
export function useMakerActions({ draft, isNew }: { draft: LessonDraft; isNew: boolean }) {
  const router = useRouter();
  const changes = useChangeActions();
  const saved = useRef(draft);
  const made = useRef<Made | null>(null);

  return useMemo<PageLessonActions>(
    () => ({
      ...changes,
      attach: attachPicture,
      publish: async (id) => {
        const answer = await publishLessonDraftAction(id);

        if (isNew && "batchId" in answer) {
          made.current = { batchId: answer.batchId, draft: saved.current };
        }

        return answer;
      },
      save: async (input) => {
        const answer = await noteAppWrite(saveLessonDraftAction(input));

        if (answer.status === "saved") {
          saved.current = answer.draft;
        }

        return answer;
      },
      undo: async (target) => {
        const answer = await changes.undo(target);
        const { current } = made;

        if (
          current &&
          "batchId" in target &&
          target.batchId === current.batchId &&
          answer.status === "published"
        ) {
          const id = crypto.randomUUID();
          await noteAppWrite(startLessonDraftAction({ draft: current.draft, id }));
          router.replace(`/dashboard/lessons/${id}`);
        }

        return answer;
      },
    }),
    [changes, isNew, router],
  );
}
