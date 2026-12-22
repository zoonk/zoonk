/* oxlint-disable max-classes-per-file -- The browser's two connection objects, as one fake. */
import { type Page } from "@playwright/test";
import { LIVE_CALL_SDP_OFFER } from "@zoonk/testing/fixtures/language";

export const CHARACTER_REPLY = "Yes, it's still available.";
export const CHARACTER_CHECK_IN = "Hello? Are you still there?";
export const CHARACTER_GOODBYE = "Sorry, I have to go. Bye!";
export const CHARACTER_RESUME = "Sorry, we got cut off. Where were we?";

/** How long the character thinks before its words. */
const ANSWER_MS = 600;

/** How far apart GPT-Live's answers sit on its own timeline. */
const TURN_MS = 5000;

/** Its session name marks the fake peer, which the lane's provider bridge answers at once. */
const FAKE_PEER_OFFER = LIVE_CALL_SDP_OFFER.replace("\r\ns=-\r\n", "\r\ns=e2e-browser-peer\r\n");

/** The bridge's Gemini Live refuses this one, so our server gives it to GPT-Live. */
const GEMINI_DOWN_OFFER = FAKE_PEER_OFFER.replace(
  "e2e-browser-peer",
  "e2e-browser-peer e2e-gemini-down",
);

/** `fallback`: Gemini Live is down, and GPT-Live answers. */
type PeerMode = "answers" | "fallback" | "silent";

type PeerLines = { checkIn: string; goodbye: string; reply: string; resume: string };

/**
 * The model's side of a call, in the page, answering every text it's sent aloud, one turn at a time.
 * Gemini Live opens an `events` channel of its own, which alone carries the call; GPT-Live uses the
 * app's, and never says a turn is over. `silent` answers the offer and then never says it's live.
 */
function installPeer({
  answerMs,
  lines,
  mode,
  sdp,
  turnMs,
}: {
  answerMs: number;
  lines: PeerLines;
  mode: PeerMode;
  sdp: string;
  turnMs: number;
}) {
  // oxlint-disable-next-line unicorn/consistent-function-scoping -- The page gets this function's source alone.
  const read = (message: unknown, key: string): unknown =>
    typeof message === "object" && message !== null ? Reflect.get(message, key) : null;

  /** What each model answers aloud from the app, and sends it for one thing the character says. */
  const google = {
    after: [{ event_type: "interaction.status_update", status: "idle" }],
    before: [{ event_type: "interaction.status_update", status: "in_progress" }],
    say: (text: string, turn: number) => [
      { event_type: "output.transcript.start", source: "model", transcript_id: `said-${turn}` },
      { event_type: "output.transcript.delta", text, transcript_id: `said-${turn}` },
    ],
    start: { event_type: "interaction.connected" },
    textOf: (message: unknown) => {
      const content = read(message, "event_type") === "input" ? read(message, "content") : null;
      return Array.isArray(content) ? content.map((part) => read(part, "text")).join("") : null;
    },
  };

  const openAi = {
    after: [],
    before: [],
    say: (delta: string, turn: number) => [
      {
        delta,
        end_ms: turn * turnMs + 1,
        start_ms: turn * turnMs,
        type: "session.output_transcript.delta",
      },
    ],
    start: { type: "session.started" },
    textOf: (message: unknown) =>
      read(message, "type") === "session.commentary.append"
        ? String(read(message, "content"))
        : null,
  };

  class FakeChannel extends EventTarget {
    binaryType = "blob";
    earlierTurns = 0;
    label = "events";
    model: typeof google | typeof openAi = google;
    readyState = "connecting";
    private said = 0;
    private speaking = Promise.resolve();

    emit(events: object[]) {
      for (const event of this.readyState === "open" ? events : []) {
        this.dispatchEvent(new MessageEvent("message", { data: JSON.stringify(event) }));
      }
    }

    send(data: string) {
      const cue = this.model.textOf(JSON.parse(data));

      if (cue === null) {
        throw new Error(`The model doesn't answer this aloud: ${data}`);
      }

      this.speaking = this.speaking.then(() => this.say(this.lineFor(cue)));
    }

    drop() {
      this.readyState = "closed";
      this.dispatchEvent(new Event("close"));
    }

    private lineFor(cue: string): string {
      const opening = /opening line, (?<line>"(?:[^"\\]|\\.)*")/u.exec(cue)?.groups?.line;

      if (opening) {
        const resumed = cue.includes("cut off") && this.earlierTurns > 0;
        return resumed ? lines.resume : String(JSON.parse(opening));
      }

      if (cue.includes("still there")) {
        return lines.checkIn;
      }

      return cue.includes("goodbye") || cue.includes("is over") ? lines.goodbye : lines.reply;
    }

    private async say(line: string) {
      this.said += 1;
      this.emit(this.model.before);

      await new Promise((resolve) => {
        setTimeout(resolve, answerMs);
      });

      this.emit([...this.model.say(line, this.said), ...this.model.after]);
    }
  }

  class FakePeer extends EventTarget {
    connectionState = "new";
    iceGatheringState = "complete";
    localDescription: RTCSessionDescriptionInit | null = null;
    /** With Google the app's own channel never opens, so a call that used it goes nowhere. */
    private readonly offered = new FakeChannel();
    private channel = new FakeChannel();
    private readonly senders: { track: MediaStreamTrack }[] = [];
    private readonly drop = () => this.channel.drop();

    constructor() {
      super();
      globalThis.addEventListener("e2e-live-drop", this.drop);
    }

    addTrack(track: MediaStreamTrack) {
      const sender = { track };
      this.senders.push(sender);
      return sender;
    }

    createDataChannel = () => this.offered;
    getSenders = () => this.senders;

    setLocalDescription() {
      this.localDescription = { sdp, type: "offer" };
      return Promise.resolve();
    }

    setRemoteDescription(answer: RTCSessionDescriptionInit) {
      this.connectionState = "connected";
      this.dispatchEvent(new Event("connectionstatechange"));

      const turns = /^a=x-e2e-turns:(?<count>\d+)$/mu.exec(answer.sdp ?? "")?.groups?.count;

      if (answer.sdp?.includes("x-e2e-gpt-live")) {
        this.channel = this.offered;
        this.channel.model = openAi;
      }

      this.channel.earlierTurns = Number(turns ?? 0);
      this.channel.readyState = "open";

      if (this.channel !== this.offered) {
        this.dispatchEvent(Object.assign(new Event("datachannel"), { channel: this.channel }));
      }

      if (mode !== "silent") {
        this.channel.emit([this.channel.model.start]);
      }

      return Promise.resolve();
    }

    close() {
      globalThis.removeEventListener("e2e-live-drop", this.drop);
      this.connectionState = "closed";
      this.channel.readyState = "closed";
    }
  }

  Object.defineProperty(globalThis, "RTCPeerConnection", { configurable: true, value: FakePeer });
}

/** A quiet microphone, unless the test installed its own (an own property, in any order). */
function installMicrophone() {
  if (Object.hasOwn(navigator.mediaDevices, "getUserMedia")) {
    return;
  }

  Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
    configurable: true,
    value: () => {
      const context = new AudioContext();
      const silence = context.createConstantSource();
      const output = context.createMediaStreamDestination();
      silence.offset.value = 0;
      silence.connect(output);
      silence.start();
      return Promise.resolve(output.stream);
    },
  });
}

export async function quietMicrophone(page: Page) {
  await page.addInitScript(installMicrophone);
}

/** The browser refuses the microphone, as when the learner blocked it for the site. */
export async function blockMicrophone(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      configurable: true,
      value: () => Promise.reject(new DOMException("Permission denied", "NotAllowedError")),
    });
  });
}

export async function answerLiveCalls(page: Page, mode: PeerMode) {
  await quietMicrophone(page);

  await page.addInitScript(installPeer, {
    answerMs: ANSWER_MS,
    lines: {
      checkIn: CHARACTER_CHECK_IN,
      goodbye: CHARACTER_GOODBYE,
      reply: CHARACTER_REPLY,
      resume: CHARACTER_RESUME,
    },
    mode,
    sdp: mode === "fallback" ? GEMINI_DOWN_OFFER : FAKE_PEER_OFFER,
    turnMs: TURN_MS,
  });

  return {
    /** The network lost the call: its channel closes without the app ending it. */
    drop: () => page.evaluate(() => globalThis.dispatchEvent(new Event("e2e-live-drop"))),
  };
}
