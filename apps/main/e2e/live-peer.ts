/* oxlint-disable max-classes-per-file -- The browser's two connection objects, as one fake. */
import { type Page } from "@playwright/test";
import { LIVE_CALL_SDP_OFFER } from "@zoonk/testing/fixtures/language";

export const CHARACTER_REPLY = "Yes, it's still available.";
export const CHARACTER_CHECK_IN = "Hello? Are you still there?";
export const CHARACTER_GOODBYE = "Sorry, I have to go. Bye!";
export const CHARACTER_RESUME = "Sorry, we got cut off. Where were we?";

/** How long the character thinks before its words. */
const ANSWER_MS = 600;

/** Its session name marks the fake peer, which the lane's provider bridge answers at once. */
const FAKE_PEER_OFFER = LIVE_CALL_SDP_OFFER.replace("\r\ns=-\r\n", "\r\ns=e2e-browser-peer\r\n");

type PeerMode = "answers" | "silent";

type PeerLines = { checkIn: string; goodbye: string; reply: string; resume: string };

/**
 * Google's side of a call, in the page: it opens an `events` channel of its own, which alone carries
 * the call, and answers every text it's sent aloud, one turn at a time. `silent` answers the offer
 * and then never says the call is live.
 */
function installPeer({
  answerMs,
  lines,
  mode,
  sdp,
}: {
  answerMs: number;
  lines: PeerLines;
  mode: PeerMode;
  sdp: string;
}) {
  class FakeChannel extends EventTarget {
    binaryType = "blob";
    earlierTurns = 0;
    label = "events";
    readyState = "connecting";
    private said = 0;
    private speaking = Promise.resolve();

    private static isInput(message: unknown): message is { content: { text: string }[] } {
      return (
        typeof message === "object" &&
        message !== null &&
        "event_type" in message &&
        message.event_type === "input"
      );
    }

    emit(...events: object[]) {
      if (this.readyState === "open") {
        this.dispatchEvent(new MessageEvent("message", { data: JSON.stringify({ events }) }));
      }
    }

    send(data: string) {
      const message: unknown = JSON.parse(data);

      if (!FakeChannel.isInput(message)) {
        throw new Error(`Google takes only input from the app, not ${data}`);
      }

      const cue = message.content.map(({ text }) => text).join("");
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
      const transcript = { transcript_id: `said-${this.said}` };
      this.emit({ event_type: "interaction.status_update", status: "in_progress" });

      await new Promise((resolve) => {
        setTimeout(resolve, answerMs);
      });

      this.emit(
        { ...transcript, event_type: "output.transcript.start", source: "model" },
        { ...transcript, event_type: "output.transcript.delta", text: line },
      );

      this.emit({ event_type: "interaction.status_update", status: "idle" });
    }
  }

  class FakePeer extends EventTarget {
    connectionState = "new";
    iceGatheringState = "complete";
    localDescription: RTCSessionDescriptionInit | null = null;
    /** The app's own channel never opens here, so a call that listened or spoke on it goes nowhere. */
    private readonly offered = new FakeChannel();
    private readonly google = new FakeChannel();
    private readonly senders: { track: MediaStreamTrack }[] = [];
    private readonly drop = () => this.google.drop();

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
      this.google.earlierTurns = Number(turns ?? 0);
      this.google.readyState = "open";
      this.dispatchEvent(Object.assign(new Event("datachannel"), { channel: this.google }));

      if (mode === "answers") {
        this.google.emit({ event_type: "interaction.connected" });
      }

      return Promise.resolve();
    }

    close() {
      globalThis.removeEventListener("e2e-live-drop", this.drop);
      this.connectionState = "closed";
      this.google.readyState = "closed";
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
    sdp: FAKE_PEER_OFFER,
  });

  return {
    /** The network lost the call: its channel closes without the app ending it. */
    drop: () => page.evaluate(() => globalThis.dispatchEvent(new Event("e2e-live-drop"))),
  };
}
