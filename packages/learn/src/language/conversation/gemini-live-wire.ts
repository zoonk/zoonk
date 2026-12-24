import { getString, isJsonObject } from "@zoonk/utils/json";
import {
  type LiveCallEvent,
  type LiveCallSpeaker,
  type LiveCallWire,
  type WireStep,
} from "./live-call-wire";

/** `speakers` holds who each transcript belongs to: only its first event says. */
function readEvent(event: unknown, speakers: Map<string, LiveCallSpeaker>): LiveCallEvent | null {
  const id = getString(event, "transcript_id");
  const type = getString(event, "event_type");

  if (type === "interaction.connected") {
    return { type: "connected" };
  }

  if (type === "interaction.completed" || type === "interaction.cancelled") {
    return { type: "closed" };
  }

  if (type === "interaction.status_update") {
    return readStatus(getString(event, "status"));
  }

  if (type === "output.transcript.start" && id) {
    speakers.set(id, getString(event, "source") === "user" ? "learner" : "character");
  }

  if (type !== "output.transcript.delta" || !id) {
    return null;
  }

  const speaker = speakers.get(id);
  const text = getString(event, "text");
  const interim = getString(event, "transcription_type") === "interim";
  return speaker && text && !interim ? { id, speaker, startMs: null, text, type: "words" } : null;
}

function readStatus(status: string | null): LiveCallEvent | null {
  if (status === "in_progress") {
    return { type: "turnStarted" };
  }

  return status === "idle" ? { type: "turnEnded" } : null;
}

/**
 * Every text Gemini Live is sent is the learner's input, which the character answers aloud. Measured:
 * one sent while the learner speaks joins what they're saying, and gets one answer with it.
 */
function toInput(...texts: string[]): string {
  return JSON.stringify({
    content: texts.map((text) => ({ text, type: "text" })),
    event_type: "input",
  });
}

/** Google says when each of the character's turns starts and ends, and sends words in order. */
export function createGeminiLiveWire(): LiveCallWire {
  const speakers = new Map<string, LiveCallSpeaker>();
  let learnerSpeaking = false;
  let note: string | null = null;

  const takeNote = () => {
    const taken = note === null ? [] : [note];
    note = null;
    return taken;
  };

  /** The note goes as part of what the learner is saying, or of what they typed. */
  const sendWithNote = (...typed: string[]): WireStep => {
    const taken = takeNote();
    const texts = [...taken, ...typed];

    return {
      events: taken.map(() => ({ type: "lastReplyNext" })),
      replies: texts.length > 0 ? [toInput(...texts)] : [],
    };
  };

  const hearTurn = (event: unknown): WireStep => {
    const type = getString(event, "event_type");

    if (type === "output.transcript.start") {
      learnerSpeaking = getString(event, "source") === "user";
    }

    // Their words are in, so the character is answering them.
    if (type === "output.transcript.stop") {
      learnerSpeaking = false;
    }

    return learnerSpeaking ? sendWithNote() : { events: [], replies: [] };
  };

  return {
    instruct: toInput,
    lastReply: (text) => {
      note = text;
      return learnerSpeaking ? sendWithNote() : { events: [], replies: [] };
    },
    /** One message may hold several events. */
    read: (message) => {
      const body: unknown = JSON.parse(message);
      const all = isJsonObject(body) && Array.isArray(body.events) ? body.events : [body];

      const steps = all.map((event) => {
        const heard = readEvent(event, speakers);
        const { events, replies } = hearTurn(event);
        return { events: heard ? [heard, ...events] : events, replies };
      });

      return {
        events: steps.flatMap((step) => step.events),
        replies: steps.flatMap((step) => step.replies),
      };
    },
    reply: (text) => sendWithNote(text),
    say: toInput,
    tick: () => ({ events: [], replies: [] }),
  };
}
