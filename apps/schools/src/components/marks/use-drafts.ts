"use client";

import { draftCommentsAction, readDraftsAction } from "@/lib/marks-actions";
import { useChange } from "@/lib/use-change";
import { type ClassReports } from "@zoonk/core/schools/marks/get-marks";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useEffect, useState } from "react";

const CHECK_MS = 2500;

type Draft = Pick<ClassReports["students"][number], "enrollmentId" | "state" | "text">;

/** Drafts as they're written: the page asks for them again while any is on its way, and not after. */
export function useDrafts({ classSubjectId, students, termKey }: ClassReports) {
  const t = useExtracted();
  const [read, setRead] = useState<readonly Draft[] | null>(null);
  const drafts = read ?? students;
  const isWriting = drafts.some(({ state }) => state === "writing");

  const { change, pending } = useChange({
    nothingToDraft: t("There isn’t enough from this term to write from."),
  });

  useEffect(() => {
    if (!isWriting) {
      return;
    }

    const timer = setInterval(() => {
      void safeAsync(() => readDraftsAction({ classSubjectId, termKey })).then(({ data }) => {
        if (data && data.length > 0) {
          setRead(data);
        }
      });
    }, CHECK_MS);

    return () => clearInterval(timer);
  }, [classSubjectId, isWriting, termKey]);

  const ask = (enrollmentId: string | null) =>
    change(() => draftCommentsAction({ classSubjectId, enrollmentId, termKey }), {
      onDone: () =>
        setRead(
          drafts.map((draft) => {
            const isAsked = enrollmentId
              ? draft.enrollmentId === enrollmentId
              : draft.state === "empty";

            return isAsked ? { ...draft, state: "writing" as const } : draft;
          }),
        ),
    });

  /** Kept by the teacher, before the page is read again. */
  const keep = (enrollmentId: string, text: string) =>
    setRead(
      drafts.map((draft) =>
        draft.enrollmentId === enrollmentId
          ? { ...draft, state: text ? ("done" as const) : ("empty" as const), text }
          : draft,
      ),
    );

  return { ask, drafts, isAsking: pending, keep };
}
