"use client";

import { type SheetsReading } from "@/camera/sheets.worker";
import { type Look, addFrame, settleStill } from "@/lib/tests/pile";
import {
  EMPTY_BOOK,
  type PileBook,
  type ShownRead,
  answerAsked,
  answerRow,
  countRead,
  findOwner,
  listMissing,
  putBack,
  skipAsked,
  takePage,
} from "@/lib/tests/pile-book";
import { getSheetPages } from "@/lib/tests/sheet-pages";
import { toWaitingSheet } from "@/lib/tests/to-waiting-sheet";
import { putSheet, sendWaitingSheets } from "@/offline/waiting-sheets";
import { type TestPile } from "@zoonk/core/schools/tests/see-pile";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { playSound } from "@zoonk/ui/lib/sounds";
import { useMemo, useRef, useState } from "react";
import { useStranger } from "./use-stranger";

type Settled = NonNullable<ReturnType<typeof addFrame>["settled"]>;

/**
 * A pile of tests, page by page: whose each one is, what it says, and what a person still has to look at.
 * Every page goes to the school as soon as it's settled, and waits on this phone while there's no line.
 */
export function usePile({ assignmentId, pile }: { assignmentId: string; pile: TestPile }) {
  const { meet, set: setStranger, stranger } = useStranger(pile.schoolId);
  const router = useRouter();
  const [book, setBook] = useState<PileBook>(EMPTY_BOOK);
  const [shown, setShown] = useState<ShownRead | null>(null);
  const [refused, setRefused] = useState(0);
  /** The same book, for two pages of a file that come faster than the screen draws. */
  const latest = useRef<PileBook>(EMPTY_BOOK);
  const look = useRef<Look | null>(null);
  /** The page just read, until another comes or this one leaves the camera. */
  const resting = useRef<string | null>(null);

  const paper = useMemo(
    () => ({
      pagesOf: Object.fromEntries(
        Object.keys(pile.layouts).map((variant) => [
          variant,
          getSheetPages({ paper: pile, variant }),
        ]),
      ),
      pile,
    }),
    [pile],
  );

  const turnTo = (next: PileBook) => {
    latest.current = next;
    setBook(next);
  };

  const send = async () => {
    const turnedDown = await sendWaitingSheets();

    if (turnedDown.length > 0) {
      setRefused((all) => all + turnedDown.length);
      turnTo(turnedDown.reduce((all, { input }) => putBack(all, input.sheet), latest.current));
      // Somebody else may have read some of this pile, and whose sheet is whose changed with it.
      router.refresh();
    }
  };

  const move = (step: ReturnType<typeof takePage>) => {
    turnTo(step.book);
    setStranger(step.isStranger ? { kind: "notInClass" } : null);

    if (step.shown) {
      setShown(step.shown);

      if (!step.shown.isAgain) {
        // The teacher looks at the pile and not at the phone, so it says it's ready for the next one.
        playSound("select", { silent: false });
      }
    }

    if (step.saved.length > 0) {
      step.saved.forEach((page) => putSheet(toWaitingSheet({ assignmentId, page, pile })));
      void send();
    }
  };

  const take = (settled: Settled) => move(takePage(paper, latest.current, settled));
  const [first = null] = book.asked;
  const { unread, ...read } = countRead(paper, book);

  return {
    asked: first && {
      ...first,
      enrollmentId: first.enrollmentId ?? findOwner(paper, book, first.read.sheet),
    },
    isAllRead: read.count === read.of,
    /** Sheets with a page that never came. The one just read says it by itself. */
    missing: listMissing(paper, book).filter(({ sheet }) => sheet !== shown?.sheet),
    /** They were there and left it blank, which is an answer too. */
    onBlank: () => move(answerAsked(paper, latest.current, (one) => ({ ...one, isBlank: false }))),
    /** Puts the page back on the pile, to be read again. */
    onForget: () => {
      move(skipAsked(paper, latest.current));
      resting.current = null;
    },
    /** Their student wasn't there. The page stays read, so it isn't asked about again while it's in sight. */
    onLeaveOut: () => move(skipAsked(paper, latest.current)),
    onOwner: (enrollmentId: string) =>
      move(answerAsked(paper, latest.current, (one) => ({ ...one, enrollmentId }))),
    onRow: (row: { choice: number | null; number: number }) =>
      move(answerAsked(paper, latest.current, (one) => answerRow(row, one))),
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
    pagesOf: paper.pagesOf,
    read,
    /** Pages the school turned down, which have to be read again. */
    refused,
    shown,
    stranger,
    unread,
  };
}

export type Pile = ReturnType<typeof usePile>;
