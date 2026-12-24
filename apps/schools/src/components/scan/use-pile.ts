"use client";

import { type SheetsReading } from "@/camera/sheets.worker";
import { useReason } from "@/components/reason/reason-provider";
import { NOTHING_READ, type ReadStudent, addPage, toWaitingSheet } from "@/lib/tests/count-pile";
import {
  type Look,
  type PageRead,
  addFrame,
  answerDoubt,
  isUntouched,
  settleStill,
} from "@/lib/tests/pile";
import { getSheetPages } from "@/lib/tests/sheet-pages";
import { putSheet, sendWaitingSheets } from "@/offline/waiting-sheets";
import { type TestOnPaper } from "@zoonk/core/schools/tests/see-paper";
import { playSound } from "@zoonk/ui/lib/sounds";
import { useMemo, useRef, useState } from "react";
import { useStranger } from "./use-stranger";

type Settled = NonNullable<ReturnType<typeof addFrame>["settled"]>;
/** Waiting for a person: whose it is, or what a row says. */
type Asked = Settled & {
  enrollmentId: string | null;
  /** Nothing is on it, and only a person knows whether its student was there. */
  isBlank: boolean;
};

export type Shown = {
  /** Read before, so nothing of it was added. */
  isAgain: boolean;
  name: TestOnPaper["students"][number]["name"];
  /** Pages of it read so far. */
  pages: { of: number; read: number };
  /** Null while another page of theirs is missing, and for a test that's never a mark. */
  score: { got: number; of: number } | null;
  waiting: number;
};

/** Who has been read, on this phone now or before it opened. */
function useReadStudents(paper: TestOnPaper) {
  const { layouts, sheets, students } = paper;
  const [done, setDone] = useState<ReadonlyMap<string, ReadStudent>>(new Map());
  /** The same, for two pages of a file that come faster than the screen draws. */
  const counted = useRef(new Map<string, ReadStudent>());

  const pagesOf = useMemo(
    () =>
      Object.fromEntries(
        Object.keys(layouts).map((variant) => [variant, getSheetPages({ paper, variant })]),
      ),
    [layouts, paper],
  );

  const readBefore = new Set(
    sheets.flatMap(({ enrollmentId, isRead }) => (isRead && enrollmentId ? [enrollmentId] : [])),
  );

  const whole = students.filter(({ enrollmentId }) => {
    const own = done.get(enrollmentId);
    const isWhole = own && own.pages.length >= (pagesOf[own.variant]?.length ?? 1);
    return isWhole || readBefore.has(enrollmentId);
  });

  return {
    get: (enrollmentId: string) => counted.current.get(enrollmentId) ?? NOTHING_READ,
    pagesOf,
    put: (enrollmentId: string, next: ReadStudent) => {
      counted.current.set(enrollmentId, next);
      setDone(new Map(counted.current));
    },
    read: { count: whole.length, of: students.length },
    /** Who has no test read yet, for a sheet with no name. */
    unread: students.filter(
      ({ enrollmentId }) => !readBefore.has(enrollmentId) && !done.has(enrollmentId),
    ),
    wasRead: (enrollmentId: string) => readBefore.has(enrollmentId),
  };
}

/**
 * A pile of tests, page by page: whose each one is, what it says, and what a person still has to look at.
 * Every page goes to the school as soon as it's settled, and waits on this phone while there's no line.
 */
export function usePile({ assignmentId, paper }: { assignmentId: string; paper: TestOnPaper }) {
  const { layouts, sheets, students } = paper;
  const { get, pagesOf, put, read: count, unread, wasRead } = useReadStudents(paper);
  const { meet, set: setStranger, stranger } = useStranger(paper.school.id);
  const [asked, setAsked] = useState<readonly Asked[]>([]);
  const [shown, setShown] = useState<Shown | null>(null);
  const [refused, setRefused] = useState(0);
  /** The term is closed, and only someone above whoever holds the phone can add a sheet to it. */
  const [isOverTheirHead, setIsOverTheirHead] = useState(false);
  const withReason = useReason();
  /** One reason is enough for the whole pile. */
  const why = useRef<string | undefined>(undefined);

  const askOnce: Parameters<typeof sendWaitingSheets>[0] = (send) =>
    withReason((given) => {
      why.current = given ?? why.current;
      return send(why.current);
    });

  const look = useRef<Look | null>(null);
  /** The page just read, until another comes or this one leaves the camera. */
  const resting = useRef<string | null>(null);

  const nameOf = (enrollmentId: string) =>
    students.find((student) => student.enrollmentId === enrollmentId)?.name;

  const finish = ({ enrollmentId, read }: { enrollmentId: string; read: PageRead }) => {
    const name = nameOf(enrollmentId);
    const pages = pagesOf[read.variant] ?? [];
    const page = pages.find((one) => one.page === read.page);
    const before = get(enrollmentId);

    if (!name || !page) {
      return;
    }

    if (before.pages.includes(read.page) || wasRead(enrollmentId)) {
      const all = { of: pages.length, read: pages.length };
      setShown({ isAgain: true, name, pages: all, score: null, waiting: 0 });
      return;
    }

    const next = addPage({ before, page, read, rows: layouts[read.variant] ?? [] });
    const hasScore = next.pages.length === pages.length && !paper.isFirst && next.of > 0;
    put(enrollmentId, next);

    setShown({
      isAgain: false,
      name,
      pages: { of: pages.length, read: next.pages.length },
      score: hasScore ? { got: next.got, of: next.of } : null,
      waiting: next.waiting,
    });

    // The teacher looks at the pile and not at the phone, so it says it's ready for the next one.
    playSound("select", { silent: false });
    putSheet(toWaitingSheet({ assignmentId, enrollmentId, page, paper, read }));

    void sendWaitingSheets(askOnce).then((turnedDown) => {
      setRefused((all) => all + turnedDown.length);

      if (turnedDown.some(({ reason }) => reason === "someoneAbove")) {
        setIsOverTheirHead(true);
      }
    });
  };

  /** What a settled page still needs from a person goes in line, and the rest is done at once. */
  const take = (settled: Settled) => {
    const sheet = sheets.find(({ number }) => number === settled.read.sheet);

    if (!sheet) {
      setStranger({ kind: "notInClass" });
      return;
    }

    setStranger(null);
    const owner = sheet.enrollmentId && nameOf(sheet.enrollmentId) ? sheet.enrollmentId : null;

    const isBlank = isUntouched(settled) && get(owner ?? "").pages.length === 0;

    // One of the spares, still a spare.
    if (!owner && isBlank) {
      return;
    }

    if (owner && ((settled.doubts.length === 0 && !isBlank) || wasRead(owner))) {
      finish({ enrollmentId: owner, read: settled.read });
    } else {
      setAsked((now) => [...now, { ...settled, enrollmentId: owner, isBlank }]);
    }
  };

  const settleAsked = (change: (first: Asked) => Asked) => {
    const [first, ...rest] = asked;

    if (!first) {
      return;
    }

    const next = change(first);

    if (next.enrollmentId && next.doubts.length === 0 && !next.isBlank) {
      setAsked(rest);
      finish({ enrollmentId: next.enrollmentId, read: next.read });
    } else {
      setAsked([next, ...rest]);
    }
  };

  return {
    asked: asked[0] ?? null,
    isAllRead: count.count === count.of,
    isOverTheirHead,
    /** They were there and left it blank, which is an answer too. */
    onBlank: () => settleAsked((first) => ({ ...first, isBlank: false })),
    /** Puts the page back on the pile, to be read again. */
    onForget: () => {
      setAsked((now) => now.slice(1));
      resting.current = null;
    },
    /** Their student wasn't there. The page stays read, so it isn't asked about again while it's in sight. */
    onLeaveOut: () => setAsked((now) => now.slice(1)),
    onOwner: (enrollmentId: string) => settleAsked((first) => ({ ...first, enrollmentId })),
    onRow: ({ choice, number }: { choice: number | null; number: number }) =>
      settleAsked((first) => ({
        ...first,
        doubts: first.doubts.filter((doubt) => doubt.number !== number),
        read: answerDoubt({ choice, number, read: first.read }),
      })),
    /** One frame of the camera: a sheet, another test's, or nothing. */
    onSeen: (seen: SheetsReading["seen"]) => {
      if (!seen || "otherTest" in seen) {
        resting.current = null;
        look.current = null;

        if (seen) {
          void meet(seen.otherTest);
        }

        return;
      }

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
    /** One page of a scanner's file, which is all there is to go by. False when it's no sheet of this test. */
    onStill: (seen: SheetsReading["seen"]): boolean => {
      const settled = seen && "sheet" in seen ? settleStill(seen) : null;

      if (settled) {
        take(settled);
      }

      return settled !== null;
    },
    pagesOf,
    read: count,
    /** Sheets the school turned down, which have to be read again. */
    refused,
    shown,
    stranger,
    unread,
  };
}

export type Pile = ReturnType<typeof usePile>;
