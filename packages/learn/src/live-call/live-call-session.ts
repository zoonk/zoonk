import { type ConversationTurn } from "@zoonk/core/live-calls/conversation-turn-contract";
import { liveCallSdpResponseSchema } from "@zoonk/core/live-calls/live-call-setup-contract";
import { type LiveCallLines, createGptLiveLines } from "./gpt-live-lines";
import {
  type LiveCallEvent,
  type LiveCallWire,
  type WireStep,
  createLiveCallWire,
} from "./live-call-wire";

/** A call takes two to seven seconds to connect, and one that falls back to another model longer. */
const CONNECT_TIMEOUT_MS = 30_000;

const TICK_MS = 100;

/** A disconnected peer gets this long to come back before the call counts as lost. */
const DISCONNECT_GRACE_MS = 5000;

/** Gemini Live opens a channel of its own with this label; GPT-Live uses the one we opened. */
const EVENTS_CHANNEL = "events";

export type LiveCallSession = ReturnType<typeof createLiveCallSession>;

function iceGathered(peer: RTCPeerConnection): Promise<void> {
  return new Promise((resolve) => {
    const check = () => {
      if (peer.iceGatheringState === "complete") {
        resolve();
      }
    };

    peer.addEventListener("icegatheringstatechange", check);
    check();
  });
}

async function readAnswer(response: Response) {
  if (!response.ok) {
    throw new Error(`The call's offer was refused (${response.status}).`);
  }

  return liveCallSdpResponseSchema.parse(await response.json());
}

/**
 * One call over WebRTC, straight between this browser and the model our server picked; the offer goes
 * to our own route, which holds the credentials and the character, and its answer says which model
 * took it. Not the AI SDK's session: it hears only the data channel it opens, and Google sends the
 * call's events on one of its own. `turns` is the call so far. `onLost` runs once, when the call
 * can't connect or its connection goes. `hearsLines`: our server hears each line, and picks GPT-Live.
 */
export function createLiveCallSession({
  hearsLines = false,
  onEvent,
  onLost,
  sessionUrl,
  turns,
}: {
  hearsLines?: boolean;
  onEvent: (event: LiveCallEvent) => void;
  onLost: () => void;
  sessionUrl: string;
  turns: ConversationTurn[];
}) {
  const peer = new RTCPeerConnection();
  // oxlint-disable-next-line zoonk/one-sound-player -- The character's own voice, as a live stream.
  const audio = new Audio();
  const starting = new AbortController();
  const channel = { current: peer.createDataChannel(EVENTS_CHANNEL) };
  const lines: LiveCallLines | null = hearsLines ? createGptLiveLines() : null;
  const state: { closed: boolean; wire: LiveCallWire | null } = { closed: false, wire: null };
  let grace: ReturnType<typeof setTimeout> | undefined;
  let ringing: ReturnType<typeof setTimeout> | undefined;
  let ticking: ReturnType<typeof setInterval> | undefined;

  /** Closing the peer ends the call: our server then settles it. */
  const close = () => {
    state.closed = true;
    clearTimeout(grace);
    clearTimeout(ringing);
    clearInterval(ticking);
    starting.abort();
    audio.pause();
    audio.srcObject = null;
    peer.close();
  };

  const lose = () => {
    if (!state.closed) {
      close();
      onLost();
    }
  };

  /** False when the connection no longer takes it, as when it was just lost. */
  const send = (message: string | null | undefined): boolean => {
    if (typeof message !== "string" || channel.current.readyState !== "open") {
      return false;
    }

    channel.current.send(message);
    return true;
  };

  const run = ({ events, replies }: WireStep) => {
    for (const reply of replies) {
      send(reply);
    }

    for (const event of events) {
      if (state.closed) {
        return;
      }

      if (event.type === "connected") {
        clearTimeout(ringing);
      }

      onEvent(event);
    }
  };

  // The model speaks only once the app has its answer, so the wire is there before its first message.
  const hear = ({ data }: MessageEvent<ArrayBuffer | string>) => {
    if (state.wire) {
      const message = typeof data === "string" ? data : new TextDecoder().decode(data);
      run(state.wire.read(message, Date.now()));
    }
  };

  const listen = (events: RTCDataChannel) => {
    events.binaryType = "arraybuffer";
    events.addEventListener("message", hear);

    events.addEventListener("close", () => {
      if (channel.current === events) {
        lose();
      }
    });
  };

  listen(channel.current);

  peer.addEventListener("datachannel", ({ channel: opened }) => {
    if (opened.label === EVENTS_CHANNEL) {
      channel.current = opened;
      listen(opened);
    }
  });

  peer.addEventListener("track", ({ streams, track }) => {
    if (!state.closed) {
      audio.srcObject = streams[0] ?? new MediaStream([track]);
      void audio.play().catch(() => null);
    }
  });

  peer.addEventListener("connectionstatechange", () => {
    clearTimeout(grace);

    if (peer.connectionState === "failed") {
      lose();
    }

    if (peer.connectionState === "disconnected") {
      grace = setTimeout(lose, DISCONNECT_GRACE_MS);
    }
  });

  const connect = async (stream: MediaStream) => {
    ringing = setTimeout(lose, CONNECT_TIMEOUT_MS);

    try {
      for (const track of stream.getAudioTracks()) {
        peer.addTrack(track, stream);
      }

      await peer.setLocalDescription();
      await iceGathered(peer);

      const response = await fetch(sessionUrl, {
        body: JSON.stringify({ sdp: peer.localDescription?.sdp, turns }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
        signal: starting.signal,
      });

      const { protocol, sdp } = await readAnswer(response);

      if (state.closed) {
        return;
      }

      const wire = lines ?? createLiveCallWire(protocol);
      state.wire = wire;
      ticking = setInterval(() => run(wire.tick(Date.now())), TICK_MS);
      await peer.setRemoteDescription({ sdp, type: "answer" });
    } catch {
      lose();
    }
  };

  return {
    close,
    connect,
    /** False when it came too late to be said. */
    goOn: (...said: Parameters<LiveCallLines["goOn"]>): boolean => send(lines?.goOn(...said)),
    instruct: (text: string): boolean => send(state.wire?.instruct(text)),
    lastReply: (text: string) => {
      if (state.wire) {
        run(state.wire.lastReply(text));
      }
    },
    reply: (cue: string, typed: string) => {
      if (state.wire) {
        run(lines?.replyTo(typed, cue) ?? state.wire.reply(cue));
      }
    },
    say: (text: string): boolean => send(state.wire?.say(text)),
    setMuted: (muted: boolean) => {
      for (const { track } of peer.getSenders()) {
        if (track) {
          track.enabled = !muted;
        }
      }
    },
    tell: (text: string): boolean => send(lines?.tell(text)),
  };
}
