"use client";

import { sendMarks } from "@/lib/send-marks";
import { useAskBeforeLeaving } from "@/lib/use-ask-before-leaving";
import { type TypedMark } from "@zoonk/core/schools/marks/typed-mark";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";

export type MarkPlace = { columnId: string; enrollmentId: string };
export type TypedPlace = MarkPlace & {
  typed: TypedMark;
  /** What the server had when this page was read. */
  was: TypedMark;
};

const SHOW_SAVED_MS = 1400;

type Waiting = TypedPlace & { page: object };

type Typed = {
  isFailed: boolean;
  /** Saved before the page was last asked for again, so the next reading holds it. */
  isOnPage: boolean;
  typed: TypedMark;
};

export function toMarkKey({ columnId, enrollmentId }: MarkPlace): string {
  return `${columnId}:${enrollmentId}`;
}

/**
 * Saves marks behind whoever types them. One request goes at a time and takes everything typed since the
 * last, so a class entered in a row is a few of them. What couldn't be saved stays on screen and is sent
 * again, and what was typed since always wins.
 */
export function useMarkSaver({ classSubjectId, page }: { classSubjectId: string; page: object }) {
  const t = useExtracted();
  const router = useRouter();
  const [mine, setMine] = useState<ReadonlyMap<string, Typed>>(new Map());
  const [saved, setSaved] = useState<ReadonlySet<string>>(new Set());
  const [readPage, setReadPage] = useState(page);
  const waiting = useRef(new Map<string, Waiting>());
  /** Sent with no answer back, so the school may have it or not. It goes again, as it was, before the rest. */
  const unanswered = useRef<readonly Waiting[]>([]);
  /** What the server has for what was typed over this reading of the page, which the page doesn't show yet. */
  const known = useRef(new Map<string, { page: object; typed: TypedMark }>());
  const isSending = useRef(false);

  // Read again, the page holds what was saved before it was asked for. What was typed since stays.
  if (readPage !== page) {
    setReadPage(page);
    setMine(new Map([...mine].filter(([, { isOnPage }]) => !isOnPage)));
  }

  useAskBeforeLeaving(
    () => isSending.current || waiting.current.size + unanswered.current.length > 0,
  );

  /** Shows what the page has again, but for what was typed since these were sent. */
  const forget = (keys: readonly string[]) =>
    setMine(
      (now) => new Map([...now].filter(([key]) => !keys.includes(key) || waiting.current.has(key))),
    );

  const fail = (marks: readonly Waiting[]) => {
    unanswered.current = marks;
    const unsent = new Set([...marks.map((mark) => toMarkKey(mark)), ...waiting.current.keys()]);

    setMine(
      (now) =>
        new Map(
          [...now].map(([key, own]) => [key, { ...own, isFailed: unsent.has(key) }] as const),
        ),
    );

    showErrorToast(t("Not saved yet. What you typed is still here."), {
      label: t({ description: "Sends what wasn't saved again.", message: "Try again" }),
      onClick: () => void send(),
    });
  };

  const send = async (): Promise<void> => {
    const again = unanswered.current;

    if (isSending.current || (again.length === 0 && waiting.current.size === 0)) {
      return;
    }

    isSending.current = true;
    const marks = again.length > 0 ? again : [...waiting.current.values()];

    if (again.length > 0) {
      unanswered.current = [];
    } else {
      waiting.current.clear();
    }

    const answer = await sendMarks({
      classSubjectId,
      marks: marks.map(({ columnId, enrollmentId, page: seen, typed, was }) => {
        const previous = known.current.get(toMarkKey({ columnId, enrollmentId }));

        return {
          columnId,
          enrollmentId,
          typed,
          was: previous?.page === seen ? previous.typed : was,
        };
      }),
    });

    isSending.current = false;

    if (answer?.status !== "ready") {
      if (answer?.status === "refused" || answer?.status === "notFound") {
        forget(marks.map((mark) => toMarkKey(mark)));
        showErrorToast(t("This can’t be changed anymore."));
        await sendTheRest();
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

    const received = new Set(
      marks
        .map((mark) => toMarkKey(mark))
        .filter((key) => !theirs.includes(key) && !waiting.current.has(key)),
    );

    setSaved(received);

    globalThis.setTimeout(
      () => setSaved((current) => (current === received ? new Set() : current)),
      SHOW_SAVED_MS,
    );

    if (theirs.length > 0) {
      forget(theirs);

      showErrorToast(
        t(
          "{count, plural, one {Someone else just changed that one. It shows theirs.} other {Someone else just changed # of these. They show theirs.}}",
          { count: theirs.length },
        ),
      );
    }

    await sendTheRest();
  };

  /** Once everything typed is there, the page is read again. */
  const sendTheRest = async (): Promise<void> => {
    if (waiting.current.size > 0) {
      await send();
    } else {
      setMine(
        (now) =>
          new Map(
            [...now].map(([key, own]) => [key, { ...own, isOnPage: !own.isFailed }] as const),
          ),
      );

      router.refresh();
    }
  };

  const save = (marks: readonly TypedPlace[]) => {
    setSaved(new Set());
    marks.forEach((mark) => waiting.current.set(toMarkKey(mark), { ...mark, page }));

    setMine(
      (now) =>
        new Map([
          ...now,
          ...marks.map(
            (mark) =>
              [toMarkKey(mark), { isFailed: false, isOnPage: false, typed: mark.typed }] as const,
          ),
        ]),
    );

    void send();
  };

  return { mine, save, saved };
}
