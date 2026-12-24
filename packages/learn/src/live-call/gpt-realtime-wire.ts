import { getNumber, getString, isJsonObject } from "@zoonk/utils/json";
import { type LiveCallEvent, type LiveCallWire, type WireStep } from "./live-call-wire";

/** Words this old are playing, whether or not OpenAI said so. */
const SURELY_HEARD_MS = 1500;

/**
 * Somebody who talks again this soon after the character started was only thinking, in the middle of a
 * sentence. Its first sound comes about 1.2 seconds after they stopped.
 */
const BARELY_HEARD_MS = 700;

/** Sound that never came after this long isn't coming, so the character's turn is over. */
const NO_SOUND_MS = 6000;

const NOTHING: WireStep = { events: [], replies: [] };
const ANSWER = JSON.stringify({ type: "response.create" });

/** One answer of the character's, until its sound ended. */
type Answer = {
  id: string;
  /** When its sound started. Before that the person can go on, and nobody knows it was there. */
  heardAt: number | null;
  isStopped: boolean;
  isWritten: boolean;
  since: number;
  text: string;
};

/** What the person said in one go, and null while OpenAI is still writing it down. */
type Stretch = { startMs: number; text: string | null };

function toNote(text: string): string {
  return JSON.stringify({
    item: { content: [{ text, type: "input_text" }], role: "user", type: "message" },
    type: "conversation.item.create",
  });
}

function readResponse(event: unknown): { id: string; isWhole: boolean } {
  const response = isJsonObject(event) ? event.response : null;

  return {
    id: getString(response, "id") ?? "",
    isWhole: getString(response, "status") === "completed",
  };
}

/**
 * What the character is asked to say next, and what it's told once that's said: a note never overtakes
 * the words before it, or it would say them again.
 */
function createOutbox() {
  let words: { isForLastLine: boolean; text: string } | null = null;
  let notes: string[] = [];
  /** When it was asked to speak, until OpenAI starts on it. */
  let askedAt: number | null = null;
  let clock = 0;
  /**
   * The person talks, or just stopped: OpenAI makes an answer to that by itself, and asked for
   * another one meanwhile the character would talk over them.
   */
  let theirTurn: { stoppedAt: number | null } | null = null;

  return {
    /** Asked, and nothing came of it. */
    isLost: (at: number): boolean => {
      clock = at;
      const isLost = askedAt !== null && at - askedAt >= NO_SOUND_MS;
      askedAt = isLost ? null : askedAt;
      return isLost;
    },
    /** They stopped, and OpenAI made no answer to it. */
    isUnanswered: (at: number): boolean => {
      const stoppedAt = theirTurn?.stoppedAt ?? null;
      const isUnanswered = stoppedAt !== null && at - stoppedAt >= NO_SOUND_MS;
      theirTurn = isUnanswered ? null : theirTurn;
      return isUnanswered;
    },
    say: (text: string, isForLastLine: boolean) => {
      words = { isForLastLine, text };
    },
    setClock: (at: number) => {
      clock = at;
    },
    started: () => {
      askedAt = null;
      theirTurn = null;
    },
    take: ({ isFree }: { isFree: boolean }): string[] => {
      if (askedAt !== null || !isFree) {
        return [];
      }

      if (words === null) {
        const told = notes;
        notes = [];
        return told;
      }

      if (theirTurn) {
        return [];
      }

      const said = toNote(words.text);
      words = null;
      askedAt = clock;
      return [said, ANSWER];
    },
    tell: (text: string) => {
      notes = [...notes, toNote(text)];
    },
    /** Whoever talks again is answered next, not told what goes with the line before. */
    theyStart: () => {
      theirTurn = { stoppedAt: null };
      words = words?.isForLastLine ? null : words;
    },
    theyStop: () => {
      theirTurn = { stoppedAt: clock };
    },
  };
}

/** What the person says, until it's a line: whole once OpenAI wrote all of it down. */
function createStretches() {
  const stretches = new Map<string, Stretch>();
  let goesOn = false;
  /** When the answer to their last line was first heard. Others, such as a check-in, cut nothing in two. */
  let answeredAt: number | null = null;

  return {
    /** They said more since their last line, and it isn't a line yet. */
    hasMore: (): boolean => stretches.size > 0,
    /** `heardAt`: when the character they talk over was first heard. */
    start: (
      id: string,
      { at, heardAt, startMs }: { at: number; heardAt: number | null; startMs: number },
    ) => {
      const isBarelyAnswered =
        heardAt !== null && heardAt === answeredAt && at - heardAt < BARELY_HEARD_MS;

      // Words still being written down are one line with these anyway.
      goesOn ||= stretches.size === 0 && isBarelyAnswered;
      stretches.set(id, { startMs, text: null });
    },
    takeLine: (heardAt: number): LiveCallEvent[] => {
      const said = [...stretches.values()];

      if (said.length === 0 || said.some(({ text }) => text === null)) {
        return [];
      }

      const text = said.flatMap((stretch) => stretch.text || []).join(" ");
      const line: LiveCallEvent = { goesOn, text, type: "lineOver" };
      // A cough is no line, so what comes after it goes on only from what the cough did.
      answeredAt = text || goesOn ? heardAt : null;
      stretches.clear();
      goesOn = false;
      return text ? [line] : [];
    },
    /** Null for words nobody heard starting. */
    write: (id: string, text: string): Stretch | null => {
      const stretch = stretches.get(id);

      if (!stretch) {
        return null;
      }

      stretches.set(id, { ...stretch, text });
      return stretch;
    },
  };
}

/**
 * GPT Realtime answers by itself as soon as the person stops, and OpenAI stops it when they go on. It
 * makes one answer at a time, so what it's asked to say waits for the one it's making. OpenAI writes
 * down what the person said late, often with the answer already playing: their line is over once both
 * are here.
 */
export function createGptRealtimeWire(): LiveCallWire {
  const stretches = createStretches();
  let answer: Answer | null = null;
  const outbox = createOutbox();
  /** Where the character's words go on the call's timeline: after the last thing it heard. */
  let answersAt = 0;

  const send = (): string[] => outbox.take({ isFree: !answer || answer.isWritten });

  const toWords = ({ id }: Answer, text: string): LiveCallEvent[] =>
    text ? [{ id, speaker: "character", startMs: answersAt, text, type: "words" }] : [];

  const takeLine = (): LiveCallEvent[] =>
    answer && answer.heardAt !== null ? stretches.takeLine(answer.heardAt) : [];

  /** Its words so far go up at once, and whatever the person said before it is a whole line. */
  const markHeard = (at: number): WireStep => {
    if (!answer || answer.heardAt !== null) {
      return NOTHING;
    }

    answer = { ...answer, heardAt: at };
    return { events: [...toWords(answer, answer.text), ...takeLine()], replies: [] };
  };

  const endTurn = (): WireStep => {
    answer = null;
    return { events: [{ type: "turnEnded" }], replies: send() };
  };

  const start = (event: unknown, at: number): WireStep => {
    outbox.started();
    // One it was asked for while the last still plays comes right behind it.
    const heardAt = answer?.heardAt ?? null;

    answer = {
      heardAt,
      id: readResponse(event).id,
      isStopped: false,
      isWritten: false,
      since: at,
      text: "",
    };

    return { events: [{ type: "turnStarted" }], replies: [] };
  };

  const write = (event: unknown): WireStep => {
    const text = getString(event, "delta") ?? "";

    if (answer?.id !== getString(event, "response_id")) {
      return NOTHING;
    }

    answer = { ...answer, text: `${answer.text}${text}` };
    return { events: answer.heardAt === null ? [] : toWords(answer, text), replies: [] };
  };

  const finish = (event: unknown): WireStep => {
    const { id, isWhole } = readResponse(event);

    if (answer?.id !== id) {
      return NOTHING;
    }

    // Stopped before anybody heard it, because the person went on: nothing was answered.
    if (answer.heardAt === null && !isWhole) {
      return endTurn();
    }

    const said = answer.text.trim();
    const answered: LiveCallEvent[] = said ? [{ text: said, type: "answered" }] : [];
    answer = { ...answer, isWritten: true };
    const { events, replies } = answer.isStopped ? endTurn() : NOTHING;
    return { events: [...answered, ...events], replies: [...replies, ...send()] };
  };

  const stop = (event: unknown): WireStep => {
    if (answer?.id !== getString(event, "response_id")) {
      return NOTHING;
    }

    answer = { ...answer, isStopped: true };
    return answer.isWritten ? endTurn() : NOTHING;
  };

  const hearStart = (event: unknown, at: number): WireStep => {
    const id = getString(event, "item_id");
    outbox.theyStart();

    if (id) {
      stretches.start(id, {
        at,
        heardAt: answer?.heardAt ?? null,
        startMs: getNumber(event, "audio_start_ms") ?? answersAt,
      });
    }

    return { events: [], replies: send() };
  };

  const hearWords = (event: unknown, transcript: string): WireStep => {
    const id = getString(event, "item_id") ?? "";
    const text = transcript.trim();
    const stretch = stretches.write(id, text);

    if (!stretch) {
      return NOTHING;
    }

    const words: LiveCallEvent[] = text
      ? [{ id, speaker: "learner", startMs: stretch.startMs, text, type: "words" }]
      : [];

    return { events: [...words, ...takeLine()], replies: [] };
  };

  return {
    instruct: (text) => {
      outbox.tell(text);
      return send();
    },
    read: (message, at) => {
      outbox.setClock(at);
      const event: unknown = JSON.parse(message);

      switch (getString(event, "type") ?? "") {
        case "session.created":
          return { events: [{ type: "connected" }], replies: [] };
        case "input_audio_buffer.speech_started":
          return hearStart(event, at);
        case "input_audio_buffer.speech_stopped":
          answersAt = getNumber(event, "audio_end_ms") ?? answersAt;
          outbox.theyStop();
          return NOTHING;
        case "conversation.item.input_audio_transcription.completed":
          return hearWords(event, getString(event, "transcript") ?? "");
        case "conversation.item.input_audio_transcription.failed":
          return hearWords(event, "");
        case "response.created":
          return start(event, at);
        case "response.output_audio_transcript.delta":
          return write(event);
        case "output_audio_buffer.started":
          return markHeard(at);
        case "response.done":
          return finish(event);
        case "output_audio_buffer.cleared":
        case "output_audio_buffer.stopped":
          return stop(event);
        default:
          return NOTHING;
      }
    },
    say: (text, options) => {
      const isForLastLine = options?.isForLastLine ?? false;

      if (isForLastLine && stretches.hasMore()) {
        return [];
      }

      outbox.say(text, isForLastLine);
      return send();
    },
    tick: (at) => {
      if (outbox.isLost(at)) {
        return endTurn();
      }

      if (outbox.isUnanswered(at)) {
        return { events: [], replies: send() };
      }

      if (!answer || answer.heardAt !== null) {
        return NOTHING;
      }

      const waited = at - answer.since;

      if (answer.text && waited >= SURELY_HEARD_MS) {
        return markHeard(at);
      }

      return waited >= NO_SOUND_MS ? endTurn() : NOTHING;
    },
  };
}
