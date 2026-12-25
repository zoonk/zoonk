/* oxlint-disable max-classes-per-file -- The browser's two connection objects, as one fake. */
import { type Page, type Route } from "@playwright/test";
import { type LiveCallSetup } from "@zoonk/core/live-calls/live-call-setup-contract";
import { getString } from "@zoonk/utils/json";

const CONNECTION = "019b0000-0000-7000-8000-0000000000aa";
const CALL_SECONDS = 300;
const WRAP_UP_SECONDS = 45;

const SAYS_MS = 700;

type Heard = { door?: string; goalsDone: boolean[]; isDanger?: boolean; leaves?: boolean };

/** As our server would say it. The rules themselves are core's to test. */
export type CallPlan = { heard: Record<string, Heard>; starts: Record<string, string> };

function toNote(words: string): string {
  return `Read the following exactly: <say>${words}</say>`;
}

/**
 * The voice's side of a call, in the page: it answers what the person says, says what it's given and stops
 * when they talk over it, in the events OpenAI sends. `teams-says` is the person talking.
 */
function installVoice({ saysMs, starts }: { saysMs: number; starts: Record<string, string> }) {
  // oxlint-disable-next-line unicorn/consistent-function-scoping -- The page gets this function's source alone.
  const wait = (ms: number) =>
    new Promise((resolve) => {
      setTimeout(resolve, ms);
    });

  class FakeChannel extends EventTarget {
    binaryType = "blob";
    label = "events";
    readyState = "connecting";
    private clock = 0;
    private speaking = Promise.resolve();

    open() {
      this.readyState = "open";
      this.emit({ type: "session.started" });
    }

    emit(event: object) {
      if (this.readyState === "open") {
        this.dispatchEvent(new MessageEvent("message", { data: JSON.stringify(event) }));
      }
    }

    /** A thought is only taken in; anything else is said. */
    send(data: string) {
      if (data.includes('"session.thinking.append"')) {
        return;
      }

      const given = /<say>(?<words>.*)<\/say>/u.exec(data)?.groups?.words;
      const typed = /They typed: \\"(?<line>(?:[^"\\]|\\[^"])*)\\"/u.exec(data)?.groups?.line;
      const own = typed ? starts[typed] : "Are you still there?";
      this.say("output", given ? ` ${given}` : (own ?? "Hm."));
    }

    hear(text: string) {
      this.say("input", text);
      this.say("output", starts[text] ?? "Hm.");
    }

    drop() {
      this.readyState = "closed";
      this.dispatchEvent(new Event("close"));
    }

    private say(side: "input" | "output", delta: string) {
      this.speaking = this.speaking.then(async () => {
        const start = this.clock;
        this.clock += saysMs;

        this.emit({
          delta,
          end_ms: this.clock,
          start_ms: start,
          type: `session.${side}_transcript.delta`,
        });

        await wait(saysMs);
      });
    }
  }

  class FakePeer extends EventTarget {
    connectionState = "new";
    iceGatheringState = "complete";
    localDescription: RTCSessionDescriptionInit | null = null;
    private readonly channel = new FakeChannel();
    private readonly senders: { track: MediaStreamTrack }[] = [];

    private readonly hear = (event: Event) => {
      if (event instanceof CustomEvent && this.senders.some(({ track }) => track.enabled)) {
        this.channel.hear(String(event.detail));
      }
    };

    private readonly drop = () => this.channel.drop();

    constructor() {
      super();
      globalThis.addEventListener("teams-says", this.hear);
      globalThis.addEventListener("teams-drop", this.drop);
    }

    addTrack(track: MediaStreamTrack) {
      const sender = { track };
      this.senders.push(sender);
      return sender;
    }

    createDataChannel = () => this.channel;
    getSenders = () => this.senders;

    setLocalDescription() {
      this.localDescription = { sdp: "v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n", type: "offer" };
      return Promise.resolve();
    }

    setRemoteDescription() {
      this.connectionState = "connected";
      this.dispatchEvent(new Event("connectionstatechange"));
      this.channel.open();
      return Promise.resolve();
    }

    close() {
      globalThis.removeEventListener("teams-says", this.hear);
      globalThis.removeEventListener("teams-drop", this.drop);
      this.connectionState = "closed";
      this.channel.readyState = "closed";
    }
  }

  Object.defineProperty(globalThis, "RTCPeerConnection", { configurable: true, value: FakePeer });
}

function installMicrophone({ isBlocked }: { isBlocked: boolean }) {
  Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
    configurable: true,
    value: () => {
      if (isBlocked) {
        return Promise.reject(new DOMException("Permission denied", "NotAllowedError"));
      }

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

function readSent(route: Route, key: "requestId" | "text"): string {
  return getString(route.request().postDataJSON(), key) ?? "";
}

export async function fakeVoice(
  page: Page,
  {
    isMicrophoneBlocked = false,
    opening,
    ...plan
  }: CallPlan & { isMicrophoneBlocked?: boolean; opening: string },
) {
  const asked: { line: string; requestId: string }[] = [];
  const sent = { connections: 0 };

  await page.addInitScript(installMicrophone, { isBlocked: isMicrophoneBlocked });
  await page.addInitScript(installVoice, { saysMs: SAYS_MS, starts: plan.starts });

  await page.route("**/api/practice/calls", async (route) => {
    sent.connections += 1;

    await route.fulfill({
      json: {
        setup: {
          connectionId: CONNECTION,
          continuesCall: sent.connections > 1,
          deadlineAt: new Date(Date.now() + CALL_SECONDS * 1000).toISOString(),
          script: {
            cues: {
              checkIn: "Ask if they're there",
              goodbye: toNote("I have to go. Bye."),
              lastReply: toNote("I have to go. Bye."),
              opening: toNote(sent.connections > 1 ? "So. Where were we?" : opening),
              typedReply: "They typed: ",
            },
            timing: {
              answerWaitMs: 8000,
              characterQuietMs: 1500,
              checkInMs: 25_000,
              goodbyeQuietMs: 3000,
              goodbyeRetryMs: 8000,
              quietGoodbyeMs: 60_000,
              quietHintMs: 12_000,
            },
            wrapUp: { goodbyeMs: 8000, roundMs: null },
          },
          seconds: CALL_SECONDS + WRAP_UP_SECONDS,
          sessionUrl: `/api/practice/calls/${CONNECTION}`,
          talkSeconds: CALL_SECONDS,
        } satisfies LiveCallSetup,
        status: "ready",
      },
    });
  });

  await page.route(`**/api/practice/calls/${CONNECTION}**`, (route) =>
    route.fulfill(
      route.request().method() === "DELETE"
        ? { json: { status: "ended" } }
        : { json: { protocol: "gpt-live", sdp: "v=0" }, status: 201 },
    ),
  );

  await page.route(`**/api/practice/calls/${CONNECTION}/line`, async (route) => {
    const [requestId, text] = [readSent(route, "requestId"), readSent(route, "text")];

    asked.push({ line: text, requestId });

    const {
      door,
      goalsDone,
      isDanger = false,
      leaves = false,
    } = plan.heard[text] ?? { goalsDone: [] };

    await route.fulfill({
      json: { goalsDone, isDanger, leaves, note: "Your mood", opensDoor: door !== undefined },
    });
  });

  await page.route(`**/api/practice/calls/${CONNECTION}/door`, async (route) => {
    const requestId = readSent(route, "requestId");
    const line = asked.find((said) => said.requestId === requestId)?.line ?? "";
    await route.fulfill({ json: { note: toNote(plan.heard[line]?.door ?? "") } });
  });

  return {
    drop: () => page.evaluate(() => globalThis.dispatchEvent(new Event("teams-drop"))),
    lines: () => asked.map(({ line }) => line),
    say: (text: string) =>
      page.evaluate(
        (line) => globalThis.dispatchEvent(new CustomEvent("teams-says", { detail: line })),
        text,
      ),
  };
}
