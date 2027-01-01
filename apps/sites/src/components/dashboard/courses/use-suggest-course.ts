"use client";

import { readCourseMaterialAction } from "@/lib/dashboard/draft-ask-actions";
import { type MaterialSection } from "@zoonk/core/brands/draft-asks/read-course-material";
import { usePoll } from "@zoonk/learn/_utils/use-poll";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { type Drafting, useDrafting } from "../lessons/drafted/use-drafting";
import { type SentMaterial } from "../material/use-material";

const LOOK_MS = 2000;

type Waiting = { material: SentMaterial; words: string };

/**
 * From what someone gave to a course they can change. Reading it is free, and when a site holds
 * several courses they pick one before our AI looks at any.
 */
export function useSuggestCourse({
  language,
  productId,
}: {
  language: string;
  productId: string | null;
}) {
  const t = useExtracted();
  const { ask, state } = useDrafting("courses");
  const [waiting, setWaiting] = useState<Waiting | null>(null);
  const [pagesRead, setPagesRead] = useState(0);
  const [sections, setSections] = useState<MaterialSection[] | null>(null);
  const [problem, setProblem] = useState<Drafting | null>(null);
  const [isSending, startSending] = useTransition();
  const isReading = waiting !== null && sections === null;

  function askFor({ material, words }: Waiting, section: MaterialSection | null) {
    setWaiting(null);
    setSections(null);

    ask({
      documentIds: material.documentIds,
      kind: "course",
      language,
      pictureIds: material.pictureIds,
      problemId: null,
      productId,
      section: section?.address ?? null,
      title: words,
    });
  }

  const poll = usePoll({
    active: isReading,
    intervalMs: LOOK_MS,
    onPoll: async () => {
      const { data } = await safeAsync(() =>
        readCourseMaterialAction(waiting?.material.documentIds),
      );

      if (!waiting || !data) {
        return;
      }

      if (data.status === "reading") {
        setPagesRead(data.pages);
      } else if (data.status !== "ready") {
        const said = "title" in data ? data.title : undefined;
        setWaiting(null);
        setProblem({ phase: "failed", problem: "unreadable", said });
      } else if (data.sections.length > 1) {
        setSections(data.sections);
      } else {
        askFor(waiting, null);
      }
    },
  });

  const isLost = poll.status === "failed" || poll.status === "timedOut";

  function toState(): Drafting {
    if (isLost) {
      return { phase: "failed", problem: "slow" };
    }

    return isReading ? { phase: "reading" } : (problem ?? state);
  }

  return {
    isSending,
    names: {
      detail:
        isReading && pagesRead > 0
          ? t("{count, plural, one {# page} other {# pages}}", { count: pagesRead })
          : undefined,
      reading: isReading
        ? t({
            description: "While we open the links and files a course will be written from.",
            message: "Reading what you gave us",
          })
        : t("Planning the lessons…"),
    },
    pick: (section: MaterialSection) => {
      if (waiting) {
        askFor(waiting, section);
      }
    },
    sections,
    state: toState(),
    suggest: ({ send, words }: { send: () => Promise<SentMaterial | null>; words: string }) => {
      setProblem(null);

      startSending(async () => {
        const { data: material } = await safeAsync(send);

        if (material && material.documentIds.length > 0) {
          setWaiting({ material, words });
        } else if (material) {
          setProblem({ phase: "failed", problem: "noLesson" });
        }
      });
    },
  };
}
