import { MS_PER_DAY } from "@zoonk/utils/date";
import { asksBack, readAsks } from "./message-asks";
import { isLetter } from "./message-audience";
import { type GotCopy } from "./reply-keys";

/** After a week without a word, nobody is still talking. */
const TALK_DAYS = 7;
/** A letter to everybody is only on somebody's mind the day it came. */
const LETTER_DAYS = 1;

/**
 * One thing a phone was written about, with its copies, the newest first. Two parents who share a phone each got a
 * copy of the same message.
 */
export type GotTalk = {
  copies: readonly GotCopy[];
  /** A child nobody has explained today, or an alarm nobody closed. */
  isMissing: boolean;
  /** Something they may still be answering, and not only something they once got. */
  isOpen: boolean;
};

function isMissing({ delivery: { message }, today }: GotCopy): boolean {
  const { absence } = message;

  if (absence?.state === "asked") {
    return absence.startsOn <= today && absence.endsOn >= today;
  }

  // Nobody closed it, whatever day it's from.
  return absence?.state === "alarm";
}

/** A question of the school's that nobody at this phone answered yet. An absence is open while its child is missing. */
function isUnanswered(copies: readonly GotCopy[]): boolean {
  return Map.groupBy(copies, ({ delivery }) => delivery.messageId)
    .values()
    .some(
      (same) =>
        same.every(({ delivery }) => delivery.answeredAt === null) &&
        same.some(
          ({ delivery: { message }, isTooLate }) =>
            !isTooLate && message.absenceId === null && asksBack(readAsks(message.asks)),
        ),
    );
}

const isWithin = (at: Date, days: number, now: Date) =>
  now.getTime() - at.getTime() < days * MS_PER_DAY;

/** What this phone was written about, and which of it is still being talked about, in every school. */
export function listGotTalks({ got, now }: { got: readonly GotCopy[]; now: Date }): GotTalk[] {
  const letter = got.find(({ delivery }) => isLetter(delivery.message))?.delivery;

  const talks = Map.groupBy(got, ({ delivery: { childIds, message, messageId } }) =>
    [message.threadId ?? messageId, ...childIds.toSorted()].join(","),
  );

  return [...talks.values()].map((copies) => {
    const missing = copies.some((copy) => isMissing(copy));

    const isTalk = copies.some(
      ({ lastWordAt }) => lastWordAt !== null && isWithin(lastWordAt, TALK_DAYS, now),
    );

    const isNewLetter =
      letter !== undefined &&
      isWithin(letter.message.createdAt, LETTER_DAYS, now) &&
      copies.some(({ delivery }) => delivery.messageId === letter.messageId);

    return {
      copies,
      isMissing: missing,
      isOpen: missing || isUnanswered(copies) || isTalk || isNewLetter,
    };
  });
}
