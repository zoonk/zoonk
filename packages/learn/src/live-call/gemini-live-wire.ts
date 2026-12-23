import { getString, isJsonObject } from "@zoonk/utils/json";
import { type LiveCallEvent, type LiveCallSpeaker, type LiveCallWire } from "./live-call-wire";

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

/** Every text Gemini Live is sent is the learner's input, which the character answers aloud. */
function toInput(text: string): string {
  return JSON.stringify({ content: [{ text, type: "text" }], event_type: "input" });
}

/** Google says when each of the character's turns starts and ends, and sends words in order. */
export function createGeminiLiveWire(): LiveCallWire {
  const speakers = new Map<string, LiveCallSpeaker>();

  return {
    instruct: toInput,
    /** One message may hold several events. */
    read: (message) => {
      const body: unknown = JSON.parse(message);
      const all = isJsonObject(body) && Array.isArray(body.events) ? body.events : [body];

      const events = all
        .map((event) => readEvent(event, speakers))
        .filter((event) => event !== null);

      return { events, replies: [] };
    },
    say: toInput,
    tick: () => ({ events: [], replies: [] }),
  };
}
