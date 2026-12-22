import { getString, isJsonObject } from "@zoonk/utils/json";

type Speaker = "character" | "learner";

/** What a call hears from Google, the same on web, Apple and Android. */
export type LiveCallEvent =
  | { type: "connected" }
  /** The character's turn: from when it takes the learner's words in until it finished answering. */
  | { type: "turnStarted" }
  | { type: "turnEnded" }
  /** Words in order: the learner's whole sentence, then the character's as they're said. */
  | { id: string; speaker: Speaker; text: string; type: "words" }
  | { type: "closed" };

/** `speakers` holds who each transcript belongs to: only its first event says. */
function readEvent(event: unknown, speakers: Map<string, Speaker>): LiveCallEvent | null {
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
  return speaker && text && !interim ? { id, speaker, text, type: "words" } : null;
}

function readStatus(status: string | null): LiveCallEvent | null {
  if (status === "in_progress") {
    return { type: "turnStarted" };
  }

  return status === "idle" ? { type: "turnEnded" } : null;
}

/** One message may hold several events. */
export function createLiveCallEventReader() {
  const speakers = new Map<string, Speaker>();

  return (message: string): LiveCallEvent[] => {
    const body: unknown = JSON.parse(message);
    const events = isJsonObject(body) && Array.isArray(body.events) ? body.events : [body];
    return events.map((event) => readEvent(event, speakers)).filter((event) => event !== null);
  };
}
