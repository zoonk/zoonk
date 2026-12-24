import { getString, isJsonObject } from "@zoonk/utils/json";
import {
  type LiveCallEvent,
  type LiveCallSpeaker,
  type LiveCallWire,
  type WireStep,
} from "./live-call-wire";

/** Only a transcript's first event says whose it is, and it comes as they start to speak. */
type Transcript = { order: number; speaker: LiveCallSpeaker };

function readEvent(event: unknown, transcripts: Map<string, Transcript>): LiveCallEvent | null {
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
    const speaker = getString(event, "source") === "user" ? "learner" : "character";
    transcripts.set(id, { order: transcripts.size, speaker });
  }

  if (type !== "output.transcript.delta" || !id) {
    return null;
  }

  const transcript = transcripts.get(id);
  const text = getString(event, "text");
  const interim = getString(event, "transcription_type") === "interim";
  return transcript && text && !interim ? { ...transcript, id, text, type: "words" } : null;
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

/**
 * Google says when each of the character's turns starts and ends. It sends the learner's words only
 * as the character answers them, and now and then after the answer's first ones.
 */
export function createGeminiLiveWire(): LiveCallWire {
  const transcripts = new Map<string, Transcript>();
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

  const hearTurn = (event: unknown) => {
    const type = getString(event, "event_type");

    if (type === "output.transcript.start") {
      learnerSpeaking = getString(event, "source") === "user";
    }

    // Their words are in, so the character is answering them.
    if (type === "output.transcript.stop") {
      learnerSpeaking = false;
    }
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

      for (const event of all) {
        hearTurn(event);
      }

      const events = all
        .map((event) => readEvent(event, transcripts))
        .filter((event) => event !== null);

      const noted = learnerSpeaking ? sendWithNote() : { events: [], replies: [] };
      return { ...noted, events: [...events, ...noted.events] };
    },
    reply: (text) => sendWithNote(text),
    say: (text) => toInput(text),
    tick: () => ({ events: [], replies: [] }),
  };
}
