import { createGptLiveWire } from "./gpt-live-wire";
import { type LiveCallEvent, type LiveCallWire, type WireStep } from "./live-call-wire";

/**
 * Their words come in pieces, the last about a second after they stopped. A line goes to our server once
 * none came for this long and it's being answered: three in ten had more to come (measured on 104), and
 * those go again, whole.
 */
const WORDS_SETTLED_MS = 250;

/** Now and then the character says nothing to a whole line, and our server hears that line too. */
const UNANSWERED_MS = 2500;

/** Somebody who talks again this soon after the character started was only thinking, in mid-sentence. */
const BARELY_HEARD_MS = 700;

/** Words our server gave it come about 1.5 seconds later (measured). After this long they aren't coming. */
const NO_WORDS_MS = 6000;

/** It hands over what only our rules decide. They answer by themselves, once they heard the line. */
const NOT_DECIDED = "Nothing is decided yet. Go on thinking out loud, then wait.";

type Words = Extract<LiveCallEvent, { type: "words" }>;
type Said = { at: number; id: string; text: string };
type Line = Said & { answered: string; goesOn: boolean };

export type LiveCallLines = LiveCallWire & {
  /**
   * What our server has the character say behind the words it started with. Null once the person has
   * gone on, since it answered an earlier line, unless it's the last thing the character says.
   */
  goOn: (text: string, options: { isLast: boolean }) => string | null;
  /** A line they typed, and how the character is told of it. */
  replyTo: (typed: string, cue: string) => WireStep;
  /** How the character takes what comes next, without a word about it. */
  tell: (text: string) => string | null;
};

/** Words after a pause come without the space that parts them from the last ones. */
function addTo(said: Said | null, { id, text }: Words, at: number): Said {
  const gap = said && said.id !== id && !text.startsWith(" ") ? " " : "";
  return { at, id, text: `${said?.text ?? ""}${gap}${text}` };
}

/**
 * GPT-Live on a call whose lines our server hears, one by one, while the character already answers
 * them. The same connection as any other call: this only reads from its words when a line is over
 * and what the character said to it.
 */
export function createGptLiveLines(): LiveCallLines {
  const wire = createGptLiveWire({ lookup: NOT_DECIDED });
  let clock = 0;
  let line: Line | null = null;
  let lineBefore: Said | null = null;
  /** Where its answer to their latest line starts, on the call's own timeline. */
  let answersAt: number | null = null;
  /** What it said since their latest line. */
  let answer: Said | null = null;
  /** Our server's words: sent and not heard yet since `sentAt`, or being said. */
  let given: { sentAt: number | null } | null = null;
  let note: string | null = null;

  const takeAnswer = (): string => {
    const text = answer?.text.trim() ?? "";
    answer = null;
    return text;
  };

  const hearPerson = (words: Words, at: number) => {
    if (line) {
      line = { ...line, ...addTo(line, words, at) };
      return;
    }

    const isLate = answersAt !== null && words.order < answersAt;
    const isBarelyAnswered = answersAt !== null && words.order - answersAt < BARELY_HEARD_MS;
    const goesOn = lineBefore !== null && isBarelyAnswered;

    line = {
      ...addTo(goesOn ? lineBefore : null, words, at),
      // What the character was still saying belongs to the line before.
      answered: goesOn ? "" : takeAnswer(),
      goesOn,
    };

    answersAt = isLate ? answersAt : null;
  };

  const hearCharacter = (words: Words, at: number) => {
    answersAt ??= words.order;
    answer = addTo(answer, words, at);
    given &&= { sentAt: null };
  };

  const takeLine = (at: number): LiveCallEvent[] => {
    const quietMs = line ? at - line.at : 0;
    const isAnswered = answersAt !== null && quietMs >= WORDS_SETTLED_MS;

    if (!line || (!isAnswered && quietMs < UNANSWERED_MS)) {
      return [];
    }

    const { answered, goesOn, text } = line;
    lineBefore = line;
    line = null;
    return [{ answered, goesOn, text: text.trim(), type: "lineOver" }];
  };

  const settle = (at: number): LiveCallEvent[] => {
    const isLost = typeof given?.sentAt === "number" && at - given.sentAt >= NO_WORDS_MS;
    given = isLost ? null : given;
    return [...takeLine(at), ...(isLost ? [{ type: "turnEnded" } as const] : [])];
  };

  const takeNote = (): string[] => {
    const told = given || note === null ? [] : [wire.tell(note)];
    note = given ? note : null;
    return told;
  };

  const follow = ({ events, replies }: WireStep, at: number): WireStep => {
    clock = at;

    const followed = events.flatMap((event): LiveCallEvent[] => {
      if (event.type === "words") {
        const hear = event.speaker === "learner" ? hearPerson : hearCharacter;
        hear(event, at);
        return [event];
      }

      if (event.type !== "turnEnded") {
        return [event];
      }

      // Its turn goes on until our words were said, or a call that ends with them would end first.
      if (given?.sentAt) {
        return [];
      }

      given = null;
      return [event];
    });

    const settled = settle(at);
    return { events: [...followed, ...settled], replies: [...replies, ...takeNote()] };
  };

  return {
    ...wire,
    goOn: (text, { isLast }) => {
      if (line && !isLast) {
        return null;
      }

      given = { sentAt: clock };
      return wire.instruct(text);
    },
    read: (message, at) => follow(wire.read(message, at), at),
    replyTo: (typed, cue) => {
      const { events, replies } = wire.reply(cue);
      const said = { answered: takeAnswer(), goesOn: false, text: typed };
      const over = { ...said, type: "lineOver" } as const;
      lineBefore = { at: clock, id: "typed", text: typed };
      answersAt = null;
      return { events: [...events, over], replies };
    },
    // Behind the words it goes with: right after them, a note that nothing is decided took them back.
    tell: (text) => {
      if (given) {
        note = text;
        return null;
      }

      return wire.tell(text);
    },
    tick: (at) => follow(wire.tick(at), at),
  };
}
