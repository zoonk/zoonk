/* oxlint-disable max-classes-per-file -- The browser's two connection objects, as one fake. */
import { type Page, type Route } from "@playwright/test";
import { getString } from "@zoonk/utils/json";

const CONNECTION = "019b0000-0000-7000-8000-0000000000aa";
const CALL_SECONDS = 300;
const WRAP_UP_SECONDS = 45;

/** How long somebody takes to say a line here, whichever side it is. */
const SAYS_MS = 700;

type Heard = { door?: string; goalsDone: boolean[]; isDanger?: boolean; leaves?: boolean };

/** What each line comes to, as our server would say it. The rules themselves are core's to test. */
export type CallPlan = {
  heard: Record<string, Heard>;
  /** What the other person starts to answer by themselves. */
  starts: Record<string, string>;
};

function toNote(words: string): string {
  return `NOTE\n\nSay exactly this, all of it and nothing else: ${JSON.stringify(words)}`;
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
    private count = 0;
    private note = "";
    private speaking = Promise.resolve();

    open() {
      this.readyState = "open";
      this.emit({ type: "session.created" });
    }

    emit(event: object) {
      if (this.readyState === "open") {
        this.dispatchEvent(new MessageEvent("message", { data: JSON.stringify(event) }));
      }
    }

    send(data: string) {
      const note = /"text":(?<text>"(?:[^"\\]|\\.)*")/u.exec(data)?.groups?.text;
      this.note = note ? String(JSON.parse(note)) : this.note;

      if (data.includes('"response.create"')) {
        const words = /nothing else: (?<words>".*")/u.exec(this.note)?.groups?.words;
        const typed = /They typed: (?<line>".*")/u.exec(this.note)?.groups?.line;
        const own = typed ? starts[String(JSON.parse(typed))] : "Are you still there?";
        const said = words ? String(JSON.parse(words)) : (own ?? "Hm.");
        this.speaking = this.speaking.then(() => this.answer(said));
      }
    }

    hear(text: string) {
      this.count += 1;
      const id = `item-${this.count}`;
      const start = { audio_start_ms: this.clock, item_id: id };
      this.clock += saysMs;
      const stop = { audio_end_ms: this.clock, item_id: id };
      this.emit({ ...start, type: "input_audio_buffer.speech_started" });

      this.speaking = this.speaking
        .then(() => wait(saysMs))
        .then(() => {
          this.emit({ ...stop, type: "input_audio_buffer.speech_stopped" });

          this.emit({
            item_id: id,
            transcript: text,
            type: "conversation.item.input_audio_transcription.completed",
          });

          return this.answer(starts[text] ?? "Hm.");
        });
    }

    drop() {
      this.readyState = "closed";
      this.dispatchEvent(new Event("close"));
    }

    private async answer(words: string) {
      this.count += 1;
      const id = `response-${this.count}`;
      this.emit({ response: { id }, type: "response.created" });
      this.emit({ response_id: id, type: "output_audio_buffer.started" });

      this.emit({ delta: words, response_id: id, type: "response.output_audio_transcript.delta" });

      this.emit({ response: { id, status: "completed" }, type: "response.done" });
      await wait(saysMs);
      this.emit({ response_id: id, type: "output_audio_buffer.stopped" });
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

/** Has this page's calls answered by a voice that follows `plan`, with nothing real behind it. */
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
          },
          seconds: CALL_SECONDS + WRAP_UP_SECONDS,
          sessionUrl: `/api/practice/calls/${CONNECTION}`,
          talkSeconds: CALL_SECONDS,
        },
        status: "ready",
      },
    });
  });

  await page.route(`**/api/practice/calls/${CONNECTION}**`, (route) =>
    route.fulfill(
      route.request().method() === "DELETE"
        ? { json: { status: "ended" } }
        : { json: { protocol: "gpt-realtime", sdp: "v=0" }, status: 201 },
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
    /** The network lost the call. */
    drop: () => page.evaluate(() => globalThis.dispatchEvent(new Event("teams-drop"))),
    lines: () => asked.map(({ line }) => line),
    say: (text: string) =>
      page.evaluate(
        (line) => globalThis.dispatchEvent(new CustomEvent("teams-says", { detail: line })),
        text,
      ),
  };
}
