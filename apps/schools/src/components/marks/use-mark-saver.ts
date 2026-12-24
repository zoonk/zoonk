"use client";

import { saveMarksAction } from "@/lib/marks-actions";
import { type TypedMark } from "@zoonk/core/schools/marks/typed-mark";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";

export type MarkPlace = { columnId: string; enrollmentId: string };
export type TypedPlace = MarkPlace & {
  typed: TypedMark;
  /** What the server had when this page was read. */
  was: TypedMark;
};

type Waiting = TypedPlace & { page: object };
type Typed = { isFailed: boolean; typed: TypedMark };

export function toMarkKey({ columnId, enrollmentId }: MarkPlace): string {
  return `${columnId}:${enrollmentId}`;
}

/**
 * Saves marks behind whoever types them. One request goes at a time and takes everything typed since the
 * last, so a class entered in a row is a few of them. What couldn't be saved stays on screen and is sent again.
 */
export function useMarkSaver({ classSubjectId, page }: { classSubjectId: string; page: object }) {
  const t = useExtracted();
  const router = useRouter();
  const [mine, setMine] = useState<ReadonlyMap<string, Typed>>(new Map());
  const [readPage, setReadPage] = useState(page);
  const waiting = useRef(new Map<string, Waiting>());
  /** What the server has for what was typed over this reading of the page, which the page doesn't show yet. */
  const known = useRef(new Map<string, { page: object; typed: TypedMark }>());
  const isSending = useRef(false);

  // The page was read again after everything was saved, so it holds what was typed.
  if (readPage !== page) {
    setReadPage(page);
    setMine(new Map([...mine].filter(([, { isFailed }]) => isFailed)));
  }

  const forget = (keys: readonly string[]) =>
    setMine((now) => new Map([...now].filter(([key]) => !keys.includes(key))));

  const fail = (marks: readonly Waiting[]) => {
    marks.forEach((mark) => waiting.current.set(toMarkKey(mark), mark));

    setMine(
      (now) =>
        new Map([
          ...now,
          ...marks.map((mark) => [toMarkKey(mark), { isFailed: true, typed: mark.typed }] as const),
        ]),
    );

    showErrorToast(t("Not saved yet. What you typed is still here."), {
      label: t({ description: "[button] Sends what wasn't saved again.", message: "Try again" }),
      onClick: () => void send(),
    });
  };

  const send = async (): Promise<void> => {
    if (isSending.current || waiting.current.size === 0) {
      return;
    }

    isSending.current = true;
    const marks = [...waiting.current.values()];
    waiting.current.clear();

    const { data: answer } = await safeAsync(() =>
      saveMarksAction({
        classSubjectId,
        marks: marks.map(({ columnId, enrollmentId, page: seen, typed, was }) => {
          const saved = known.current.get(toMarkKey({ columnId, enrollmentId }));
          return { columnId, enrollmentId, typed, was: saved?.page === seen ? saved.typed : was };
        }),
      }),
    );

    isSending.current = false;

    if (answer?.status !== "ready") {
      if (answer?.status === "refused" || answer?.status === "notFound") {
        forget(marks.map((mark) => toMarkKey(mark)));
        showErrorToast(t("This can’t be changed anymore."));
        router.refresh();
      } else {
        fail(marks);
      }

      return;
    }

    const theirs = answer.data.changedMeanwhile.map((mark) => toMarkKey(mark));

    marks.forEach((mark) => {
      const key = toMarkKey(mark);

      if (!theirs.includes(key)) {
        known.current.set(key, { page: mark.page, typed: mark.typed });
      }
    });

    if (theirs.length > 0) {
      forget(theirs);

      showErrorToast(
        t(
          "{count, plural, one {Someone else just changed that one. It shows theirs.} other {Someone else just changed # of these. They show theirs.}}",
          { count: theirs.length },
        ),
      );
    }

    if (waiting.current.size > 0) {
      await send();
    } else {
      router.refresh();
    }
  };

  const save = (marks: readonly TypedPlace[]) => {
    marks.forEach((mark) => waiting.current.set(toMarkKey(mark), { ...mark, page }));

    setMine(
      (now) =>
        new Map([
          ...now,
          ...marks.map(
            (mark) => [toMarkKey(mark), { isFailed: false, typed: mark.typed }] as const,
          ),
        ]),
    );

    void send();
  };

  return { mine, save };
}
