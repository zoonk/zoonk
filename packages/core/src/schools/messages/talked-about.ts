import { type Absence } from "@zoonk/db";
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
export type GotTalk = { copies: readonly GotCopy[] };

/** Cases somebody is still looking into. One a family explained isn't, though its day isn't over. */
const LOOKED_INTO = new Set<Absence["state"]>(["alarm", "asked", "toRead"]);

function isMissing({ delivery: { message }, today }: GotCopy): boolean {
  const { absence } = message;

  // An alarm nobody ended is still open, whatever day it's from.
  return (
    absence !== null &&
    LOOKED_INTO.has(absence.state) &&
    (absence.state === "alarm" || absence.day.getTime() === today.getTime())
  );
}

/** Explained already, and more may come the same day: "she has a fever too". */
function isOfToday({ delivery: { message }, today }: GotCopy): boolean {
  return (
    message.absence?.state === "explained" && message.absence.day.getTime() === today.getTime()
  );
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

/**
 * What this phone was written about, in every school, and `live` is what's still being talked about there. When
 * nothing is, a child's absence that was explained today is.
 */
export function readGotTalks({ got, now }: { got: readonly GotCopy[]; now: Date }): {
  live: GotTalk[];
  talks: GotTalk[];
} {
  const letter = got.find(({ delivery }) => isLetter(delivery.message))?.delivery;

  const byTalk = Map.groupBy(got, ({ delivery: { childIds, message, messageId } }) =>
    [message.threadId ?? messageId, ...childIds.toSorted()].join(","),
  );

  const isLive = ({ copies }: GotTalk) =>
    copies.some((copy) => isMissing(copy)) ||
    isUnanswered(copies) ||
    copies.some(({ lastWordAt }) => lastWordAt !== null && isWithin(lastWordAt, TALK_DAYS, now)) ||
    (letter !== undefined &&
      isWithin(letter.message.createdAt, LETTER_DAYS, now) &&
      copies.some(({ delivery }) => delivery.messageId === letter.messageId));

  const talks = [...byTalk.values()].map((copies) => ({ copies }));
  const live = talks.filter((talk) => isLive(talk));
  const explained = talks.filter(({ copies }) => copies.some((copy) => isOfToday(copy)));

  return { live: live.length > 0 ? live : explained, talks };
}
