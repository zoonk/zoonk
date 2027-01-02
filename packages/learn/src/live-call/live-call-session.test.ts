/* oxlint-disable max-classes-per-file, class-methods-use-this -- The browser's two connection objects, as one fake. */
import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { createLiveCallSession } from "./live-call-session";

class FakeChannel extends EventTarget {
  binaryType = "blob";
  label = "events";
  readyState = "connecting";
  send = vi.fn();

  open() {
    this.readyState = "open";
  }

  emit(event: object) {
    this.dispatchEvent(new MessageEvent("message", { data: JSON.stringify(event) }));
  }

  close() {
    this.readyState = "closed";
    this.dispatchEvent(new Event("close"));
  }
}

class FakePeer extends EventTarget {
  static last: FakePeer | null = null;
  close = vi.fn();
  connectionState = "new";
  iceGatheringState = "complete";
  localDescription = { sdp: "local-offer" };
  offered = new FakeChannel();
  opened = new FakeChannel();

  constructor() {
    super();
    FakePeer.last = this;
  }

  addTrack = vi.fn();
  createDataChannel = () => this.offered;
  getSenders = () => [];
  setLocalDescription = async () => null;

  /** Google opens a channel of its own, which carries the call's events. */
  setRemoteDescription = async () => {
    this.opened.open();
    this.dispatchEvent(Object.assign(new Event("datachannel"), { channel: this.opened }));
    this.opened.emit({ event_type: "interaction.connected" });
  };
}

function installWebRtc(
  response = () => Response.json({ protocol: "gemini-live", sdp: "remote-answer" }),
) {
  vi.stubGlobal("RTCPeerConnection", FakePeer);

  vi.stubGlobal(
    "Audio",
    class {
      pause = vi.fn();
      play = vi.fn();
    },
  );

  vi.stubGlobal(
    "fetch",
    vi.fn(async () => response()),
  );

  return { getAudioTracks: () => [{ enabled: true }] } as unknown as MediaStream;
}

function openSession() {
  const onEvent = vi.fn();
  const onLost = vi.fn();
  const turns = [{ speaker: "learner" as const, text: "Is the flat free?" }];
  const session = createLiveCallSession({ onEvent, onLost, sessionUrl: "/live-session", turns });
  return { onEvent, onLost, session, turns };
}

describe(createLiveCallSession, () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("offers the call so far, then hears and answers on the channel Google opens", async () => {
    const stream = installWebRtc();
    const { onEvent, onLost, session, turns } = openSession();
    await session.connect(stream);

    const [url, init] = vi.mocked(fetch).mock.calls[0] ?? [];

    expect(url).toBe("/live-session");

    await expect(new Response(init?.body).json()).resolves.toStrictEqual({
      sdp: "local-offer",
      turns,
    });

    expect(onEvent).toHaveBeenCalledExactlyOnceWith({ type: "connected" });
    expect(session.say("Say hello.")).toBe(true);

    expect(JSON.parse(FakePeer.last?.opened.send.mock.lastCall?.[0])).toStrictEqual({
      content: [{ text: "Say hello.", type: "text" }],
      event_type: "input",
    });

    expect(onLost).not.toHaveBeenCalled();
  });

  it("talks to GPT-Live on the app's own channel when that's who took the call", async () => {
    const stream = installWebRtc(() => Response.json({ protocol: "gpt-live", sdp: "answer" }));
    const { onEvent, session } = openSession();
    // OpenAI opens no channel of its own.
    const opens = vi.spyOn(FakePeer.prototype, "dispatchEvent").mockReturnValue(true);
    onTestFinished(() => opens.mockRestore());
    await session.connect(stream);
    onEvent.mockClear();

    FakePeer.last?.offered.open();
    FakePeer.last?.offered.emit({ type: "session.started" });

    expect(onEvent).toHaveBeenCalledExactlyOnceWith({ type: "connected" });
    expect(session.instruct("Move on to part two.")).toBe(true);

    expect(JSON.parse(FakePeer.last?.offered.send.mock.lastCall?.[0])).toStrictEqual({
      content: "Move on to part two.",
      delegation_id: null,
      type: "session.instructions.append",
    });

    session.close();
  });

  it("says once that a call dropped, and nothing when the app closed it", async () => {
    const stream = installWebRtc();
    const dropped = openSession();
    await dropped.session.connect(stream);
    FakePeer.last?.opened.close();
    FakePeer.last?.opened.close();

    const ended = openSession();
    await ended.session.connect(stream);
    ended.session.close();
    FakePeer.last?.opened.close();

    expect(dropped.onLost).toHaveBeenCalledOnce();
    expect(ended.onLost).not.toHaveBeenCalled();
  });

  it("gives up on a call a model takes in but never connects", async () => {
    vi.useFakeTimers();
    onTestFinished(() => void vi.useRealTimers());
    const stream = installWebRtc();
    const { onLost, session } = openSession();
    vi.spyOn(FakeChannel.prototype, "emit").mockImplementationOnce(() => null);
    await session.connect(stream);
    vi.advanceTimersByTime(30_000);

    expect(onLost).toHaveBeenCalledOnce();
  });

  it("says a call whose offer is refused was lost", async () => {
    const stream = installWebRtc(() => new Response(null, { status: 503 }));
    const { onLost, session } = openSession();
    await session.connect(stream);

    expect(onLost).toHaveBeenCalledOnce();
  });
});
