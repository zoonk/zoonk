"use client";

import { type SheetReading } from "@/camera/sheets.worker";
import { type Look, type PageRead, addFrame, answerDoubt, settleStill } from "@/lib/tests/pile";
import { getSheetPages } from "@/lib/tests/sheet-pages";
import { findTestAction } from "@/lib/tests/test-actions";
import { putSheet, sendWaitingSheets } from "@/offline/waiting-sheets";
import { type TestOnPaper } from "@zoonk/core/schools/tests/see-paper";
import { safeAsync } from "@zoonk/utils/error";
import { useMemo, useRef, useState } from "react";

type Settled = NonNullable<ReturnType<typeof addFrame>["settled"]>;
/** Waiting for a person: whose it is, or what a row says. */
type Asked = Settled & { enrollmentId: string | null };

export type Shown = {
  /** Read before, so nothing of it was added. */
  isAgain: boolean;
  name: TestOnPaper["students"][number]["name"];
  /** Null while another page of theirs is missing, and for a test that's never a mark. */
  score: { got: number; of: number } | null;
  /** Pages of it read so far. */
  pages: { of: number; read: number };
  /** Boxes with something written in them. */
  waiting: number;
};

export type Stranger =
  | { kind: "notInClass" }
  | { className: string; kind: "otherTest"; title: string }
  | { kind: "unknownTest" };

type Student = { got: number; of: number; pages: number[]; variant: string; waiting: number };

const NOTHING: Student = { got: 0, of: 0, pages: [], variant: "", waiting: 0 };

/** What one page gives, by the key in the phone. A question whose key was wrong gives everyone its point. */
function markPage({
  numbers,
  read: { choices, pictures },
  rows,
}: {
  numbers: readonly number[];
  read: PageRead;
  rows: TestOnPaper["layouts"][string];
}) {
  const asked = numbers.flatMap((number) => {
    const row = rows[number - 1];
    return row && row.choices > 0 ? [{ number, right: row.right }] : [];
  });

  return {
    got: asked.filter(({ number, right }) => right === null || choices.get(number) === right)
      .length,
    of: asked.length,
    waiting: [...pictures.values()].filter(Boolean).length,
  };
}

/**
 * A pile of tests, page by page: whose each one is, what it says, and what a person still has to look at.
 * Every page goes to the school as soon as it's settled, and waits on this phone while there's no line.
 */
export function usePile({ assignmentId, paper }: { assignmentId: string; paper: TestOnPaper }) {
  const { layouts, sheets, students } = paper;
  const [done, setDone] = useState<ReadonlyMap<string, Student>>(new Map());
  const [asked, setAsked] = useState<readonly Asked[]>([]);
  const [shown, setShown] = useState<Shown | null>(null);
  const [stranger, setStranger] = useState<Stranger | null>(null);
  const [refused, setRefused] = useState(0);
  /** The same as `done`, for two pages of a file that come faster than the screen draws. */
  const counted = useRef(new Map<string, Student>());
  const look = useRef<Look | null>(null);
  /** The page just read, until another comes or this one leaves the camera. */
  const resting = useRef<string | null>(null);
  const asking = useRef<number | null>(null);

  const pagesOf = useMemo(
    () =>
      Object.fromEntries(
        Object.keys(layouts).map((variant) => [variant, getSheetPages({ paper, variant })]),
      ),
    [layouts, paper],
  );

  const readBefore = useMemo(
    () =>
      new Set(
        sheets.flatMap(({ enrollmentId, isRead }) =>
          isRead && enrollmentId ? [enrollmentId] : [],
        ),
      ),
    [sheets],
  );

  const nameOf = (enrollmentId: string) =>
    students.find((student) => student.enrollmentId === enrollmentId)?.name;

  const isWhole = ({ pages, variant }: Student) => pages.length >= (pagesOf[variant]?.length ?? 1);

  const finish = ({ enrollmentId, read }: { enrollmentId: string; read: PageRead }) => {
    const name = nameOf(enrollmentId);
    const before = counted.current.get(enrollmentId) ?? NOTHING;
    const pages = pagesOf[read.variant] ?? [];
    const page = pages.find((one) => one.page === read.page);
    const rows = layouts[read.variant] ?? [];

    if (!name || !page) {
      return;
    }

    if (before.pages.includes(read.page) || readBefore.has(enrollmentId)) {
      setShown({
        isAgain: true,
        name,
        pages: { of: pages.length, read: pages.length },
        score: null,
        waiting: 0,
      });

      return;
    }

    const numbers = [...page.bubbles, ...page.written].map(({ number }) => number);
    const marks = markPage({ numbers, read, rows });

    const next = {
      got: before.got + marks.got,
      of: before.of + marks.of,
      pages: [...before.pages, read.page],
      variant: read.variant,
      waiting: before.waiting + marks.waiting,
    };

    counted.current.set(enrollmentId, next);
    setDone(new Map(counted.current));

    setShown({
      isAgain: false,
      name,
      pages: { of: pages.length, read: next.pages.length },
      score:
        next.pages.length === pages.length && !paper.isFirst && next.of > 0
          ? { got: next.got, of: next.of }
          : null,
      waiting: next.waiting,
    });

    const questionOf = (number: number) => rows[number - 1]?.questionId ?? "";

    putSheet({
      className: paper.className,
      input: {
        answers: numbers.map((number) => ({
          choice: read.choices.get(number) ?? null,
          id: crypto.randomUUID(),
          picture: null,
          questionId: questionOf(number),
        })),
        assignmentId,
        at: new Date().toISOString(),
        by: paper.seenBy,
        enrollmentId,
        sheet: read.sheet,
      },
      key: crypto.randomUUID(),
      pictures: Object.fromEntries(
        [...read.pictures].flatMap(([number, picture]) =>
          picture ? [[questionOf(number), picture]] : [],
        ),
      ),
    });

    void sendWaitingSheets().then((turnedDown) => setRefused((count) => count + turnedDown.length));

    // A phone lying on a pile says it's ready for the next one.
    navigator.vibrate?.(40);
  };

  /** What a settled page still needs from a person goes in line, and the rest is done at once. */
  const take = (settled: Settled) => {
    const sheet = sheets.find(({ number }) => number === settled.read.sheet);
    setStranger(null);

    if (!sheet || !(settled.read.variant in layouts)) {
      setStranger({ kind: "notInClass" });
      return;
    }

    const { enrollmentId } = sheet;
    const isKnown = enrollmentId !== null && nameOf(enrollmentId) !== undefined;
    const wasRead = enrollmentId !== null && readBefore.has(enrollmentId);

    if (isKnown && (settled.doubts.length === 0 || wasRead)) {
      finish({ enrollmentId, read: settled.read });
    } else {
      setAsked((now) => [...now, { ...settled, enrollmentId: isKnown ? enrollmentId : null }]);
    }
  };

  const meetStranger = async (test: number) => {
    if (asking.current === test) {
      return;
    }

    asking.current = test;
    setShown(null);

    const { data } = await safeAsync(() =>
      findTestAction({ number: test, schoolId: paper.school.id }),
    );

    setStranger(data ? { kind: "otherTest", ...data } : { kind: "unknownTest" });
  };

  const settleAsked = (change: (first: Asked) => Asked) => {
    const [first, ...rest] = asked;

    if (!first) {
      return;
    }

    const next = change(first);

    if (next.enrollmentId && next.doubts.length === 0) {
      setAsked(rest);
      finish({ enrollmentId: next.enrollmentId, read: next.read });
    } else {
      setAsked([next, ...rest]);
    }
  };

  const wholeCount = students.filter(({ enrollmentId }) => {
    const own = done.get(enrollmentId);
    return readBefore.has(enrollmentId) || (own && isWhole(own));
  }).length;

  return {
    asked: asked[0] ?? null,
    /** Puts the page back on the pile, to be read again. */
    onForget: () => {
      setAsked((now) => now.slice(1));
      resting.current = null;
    },
    onOwner: (enrollmentId: string) => settleAsked((first) => ({ ...first, enrollmentId })),
    onRow: ({ choice, number }: { choice: number | null; number: number }) =>
      settleAsked((first) => ({
        ...first,
        doubts: first.doubts.filter((doubt) => doubt.number !== number),
        read: answerDoubt(first.read, number, choice),
      })),
    /** One frame of the camera: a sheet, another test's, or nothing. */
    onSeen: (seen: { otherTest: number } | SheetReading | null) => {
      if (!seen) {
        resting.current = null;
        look.current = null;
        return;
      }

      if ("otherTest" in seen) {
        look.current = null;
        void meetStranger(seen.otherTest);
        return;
      }

      asking.current = null;
      const key = `${seen.sheet}:${seen.page}`;

      if (resting.current === key) {
        return;
      }

      const next = addFrame(look.current, seen);
      look.current = next.look;

      if (next.settled) {
        resting.current = key;
        take(next.settled);
      }
    },
    /** One page of a scanner's file, which is all there is to go by. */
    onStill: (seen: { otherTest: number } | SheetReading | null): boolean => {
      if (!seen) {
        return false;
      }

      if ("otherTest" in seen) {
        void meetStranger(seen.otherTest);
        return false;
      }

      const settled = settleStill(seen);

      if (settled) {
        take(settled);
      }

      return true;
    },
    pagesOf,
    read: { count: wholeCount, of: students.length },
    /** Sheets the school turned down, which have to be read again. */
    refused,
    shown,
    stranger,
    /** Who has no test read yet, for a sheet with no name. */
    unread: students.filter(
      ({ enrollmentId }) => !readBefore.has(enrollmentId) && !done.has(enrollmentId),
    ),
  };
}
