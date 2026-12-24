import { getNumber, getString, isJsonObject } from "@zoonk/utils/json";
import { type LiveCallEvent, type LiveCallWire, type WireStep } from "./live-call-wire";

/** Words this old are playing, whether or not OpenAI said so. */
const SURELY_HEARD_MS = 1500;

/** Sound that never came after this long isn't coming, so the character's turn is over. */
const NO_SOUND_MS = 6000;

const NOTHING: WireStep = { events: [], replies: [] };
const ANSWER = JSON.stringify({ type: "response.create" });

/** One answer of the character's, until its sound ended. */
type Answer = {
  id: string;
  /** Its sound started. Before that the person can go on, and nobody knows it was there. */
  isHeard: boolean;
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
  let words: string | null = null;
  let notes: string[] = [];
  /** When it was asked to speak, until OpenAI starts on it. */
  let askedAt: number | null = null;
  let clock = 0;

  return {
    drop: () => {
      words = null;
    },
    /** Asked, and nothing came of it. */
    isLost: (at: number): boolean => {
      clock = at;
      const isLost = askedAt !== null && at - askedAt >= NO_SOUND_MS;
      askedAt = isLost ? null : askedAt;
      return isLost;
    },
    say: (text: string) => {
      words = text;
    },
    setClock: (at: number) => {
      clock = at;
    },
    started: () => {
      askedAt = null;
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

      const said = toNote(words);
      words = null;
      askedAt = clock;
      return [said, ANSWER];
    },
    tell: (text: string) => {
      notes = [...notes, toNote(text)];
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
  const stretches = new Map<string, Stretch>();
  let answer: Answer | null = null;
  const outbox = createOutbox();
  /** Where the character's words go on the call's timeline: after the last thing it heard. */
  let answersAt = 0;

  const send = (): string[] => outbox.take({ isFree: !answer || answer.isWritten });

  const toWords = ({ id }: Answer, text: string): LiveCallEvent[] =>
    text ? [{ id, speaker: "character", startMs: answersAt, text, type: "words" }] : [];

  const takeLine = (): LiveCallEvent[] => {
    const said = [...stretches.values()];

    if (!answer?.isHeard || said.length === 0 || said.some(({ text }) => text === null)) {
      return [];
    }

    stretches.clear();
    const text = said.flatMap((stretch) => stretch.text || []).join(" ");
    return text ? [{ text, type: "lineOver" }] : [];
  };

  /** Its words so far go up at once, and whatever the person said before it is a whole line. */
  const markHeard = (): WireStep => {
    if (!answer || answer.isHeard) {
      return NOTHING;
    }

    answer = { ...answer, isHeard: true };
    return { events: [...toWords(answer, answer.text), ...takeLine()], replies: [] };
  };

  const endTurn = (): WireStep => {
    answer = null;
    return { events: [{ type: "turnEnded" }], replies: send() };
  };

  const start = (event: unknown, at: number): WireStep => {
    outbox.started();
    // One it was asked for while the last still plays comes right behind it.
    const follows = answer?.isHeard ?? false;

    answer = {
      id: readResponse(event).id,
      isHeard: follows,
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
    return { events: answer.isHeard ? toWords(answer, text) : [], replies: [] };
  };

  const finish = (event: unknown): WireStep => {
    const { id, isWhole } = readResponse(event);

    if (answer?.id !== id) {
      return NOTHING;
    }

    // Stopped before anybody heard it, because the person went on: nothing was answered.
    if (!answer.isHeard && !isWhole) {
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

  const hearStart = (event: unknown): WireStep => {
    const id = getString(event, "item_id");
    // Whoever talks over it is answered next, not told what it was about to say.
    outbox.drop();

    if (id) {
      stretches.set(id, { startMs: getNumber(event, "audio_start_ms") ?? answersAt, text: null });
    }

    return { events: [], replies: send() };
  };

  const hearWords = (event: unknown, transcript: string): WireStep => {
    const id = getString(event, "item_id") ?? "";
    const stretch = stretches.get(id);
    const text = transcript.trim();

    if (!stretch) {
      return NOTHING;
    }

    stretches.set(id, { ...stretch, text });
    const { startMs } = stretch;

    const words: LiveCallEvent[] = text
      ? [{ id, speaker: "learner", startMs, text, type: "words" }]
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
          return hearStart(event);
        case "input_audio_buffer.speech_stopped":
          answersAt = getNumber(event, "audio_end_ms") ?? answersAt;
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
          return markHeard();
        case "response.done":
          return finish(event);
        case "output_audio_buffer.cleared":
        case "output_audio_buffer.stopped":
          return stop(event);
        default:
          return NOTHING;
      }
    },
    say: (text) => {
      outbox.say(text);
      return send();
    },
    tick: (at) => {
      if (outbox.isLost(at)) {
        return endTurn();
      }

      if (!answer || answer.isHeard) {
        return NOTHING;
      }

      const waited = at - answer.since;

      if (answer.text && waited >= SURELY_HEARD_MS) {
        return markHeard();
      }

      return waited >= NO_SOUND_MS ? endTurn() : NOTHING;
    },
  };
}
