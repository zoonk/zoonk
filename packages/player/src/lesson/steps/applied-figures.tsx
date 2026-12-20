"use client";

import {
  type AppliedFigure,
  type TeachingChangeAnswerView,
} from "@zoonk/core/lesson-questions/teaching-change-contract";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { type LessonPlayerAdapters } from "../lesson-player-types";
import { AppliedFigures, UpdateFigure } from "./applied-figures-context";

const DRAWING_INTERVAL = 4000;

export function AppliedFiguresProvider({
  children,
  initial,
  pendingChangeId,
  read,
  stepId,
}: {
  children: ReactNode;
  initial?: AppliedFigure[];
  pendingChangeId?: string;
  read?: LessonPlayerAdapters["getLessonFigures"];
  stepId?: string;
}) {
  const [figures, setFigures] = useState(initial ?? []);
  const [pending, setPending] = useState(pendingChangeId);
  const [revision, setRevision] = useState(0);

  const [opened, setOpened] = useState({
    pending,
    ready: figures.some((item) => item.stepId === stepId),
    stepId,
  });

  if (opened.stepId !== stepId) {
    setOpened({ pending, ready: figures.some((item) => item.stepId === stepId), stepId });
  }

  useEffect(() => {
    if ((!pending && !revision) || !read) {
      return;
    }

    let cancelled = false;
    let remaining = 15;
    let timer: ReturnType<typeof setTimeout>;

    async function refresh() {
      const fresh = await read?.().catch(() => null);

      if (!fresh || cancelled) {
        return;
      }

      setRevision(0);
      setFigures(fresh.appliedFigures ?? []);
      setPending(fresh.pendingChangeId);
      remaining -= 1;

      if (fresh.pendingChangeId && remaining > 0) {
        timer = setTimeout(refresh, DRAWING_INTERVAL);
      }
    }

    timer = setTimeout(refresh, revision ? 0 : DRAWING_INTERVAL);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- Renew the polling window after a long pause on any screen.
  }, [pending, read, revision, stepId]);

  const update = useCallback(
    (idOfRequest: string, { change, figure }: TeachingChangeAnswerView) => {
      const changeId = change.id;
      setRevision((value) => value + 1);

      if (change.status === "undone") {
        setPending((id) => (id === changeId ? undefined : id));
        setFigures((saved) => saved.filter((item) => item.changeId !== changeId));
        return;
      }

      if (change.status !== "applied") {
        return;
      }

      setPending(changeId);

      if (!figure?.content) {
        setFigures([]);
        return;
      }

      const next = {
        changeId,
        content: figure.content,
        stepId: idOfRequest,
      } satisfies AppliedFigure;

      setFigures((saved) => [
        next,
        ...saved.filter((item) => item.stepId === idOfRequest && item.changeId !== changeId),
      ]);

      setOpened({ pending: changeId, ready: true, stepId: idOfRequest });
    },
    [],
  );

  const visible = opened.ready
    ? figures
    : figures.filter((item) => item.stepId !== stepId || item.changeId !== opened.pending);

  return (
    <UpdateFigure value={update}>
      <AppliedFigures value={visible}>{children}</AppliedFigures>
    </UpdateFigure>
  );
}
