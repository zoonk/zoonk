import {
  type ConversationTurn,
  liveCallSdpResponseSchema,
} from "@zoonk/core/language/conversations/conversation-contract";
import { type LiveCallEvent, createLiveCallEventReader } from "./live-call-events";

/** Google takes the call in after two to five seconds, and our server tries a failed one again. */
const CONNECT_TIMEOUT_MS = 25_000;

/** A disconnected peer gets this long to come back before the call counts as lost. */
const DISCONNECT_GRACE_MS = 5000;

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

async function readAnswer(response: Response): Promise<string> {
  if (!response.ok) {
    throw new Error(`The call's offer was refused (${response.status}).`);
  }

  return liveCallSdpResponseSchema.parse(await response.json()).sdp;
}

/**
 * One call over WebRTC, straight between this browser and Google; the offer goes to our own route,
 * which holds the credentials and the character. Not the AI SDK's session: it hears only the data
 * channel it opens, and Google sends the call's events on one of its own. `turns` is the call so
 * far. `onLost` runs once, when the call can't connect or its connection goes.
 */
export function createLiveCallSession({
  onEvent,
  onLost,
  sessionUrl,
  turns,
}: {
  onEvent: (event: LiveCallEvent) => void;
  onLost: () => void;
  sessionUrl: string;
  turns: ConversationTurn[];
}) {
  const peer = new RTCPeerConnection();
  // oxlint-disable-next-line zoonk/one-sound-player -- The character's own voice, as a live stream.
  const audio = new Audio();
  const starting = new AbortController();
  const readEvents = createLiveCallEventReader();
  const channel = { current: peer.createDataChannel(EVENTS_CHANNEL) };
  const state = { closed: false };
  let grace: ReturnType<typeof setTimeout> | undefined;
  let ringing: ReturnType<typeof setTimeout> | undefined;

  /** Closing the peer is what ends the call for Google: our server then settles it. */
  const close = () => {
    state.closed = true;
    clearTimeout(grace);
    clearTimeout(ringing);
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

  const hear = ({ data }: MessageEvent<ArrayBuffer | string>) => {
    const message = typeof data === "string" ? data : new TextDecoder().decode(data);

    for (const event of readEvents(message)) {
      if (state.closed) {
        return;
      }

      if (event.type === "connected") {
        clearTimeout(ringing);
      }

      onEvent(event);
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

      await peer.setRemoteDescription({ sdp: await readAnswer(response), type: "answer" });
    } catch {
      lose();
    }
  };

  return {
    close,
    connect,
    /** False when the connection no longer takes it, as when it was just lost. */
    sendText: (text: string): boolean => {
      if (channel.current.readyState !== "open") {
        return false;
      }

      channel.current.send(
        JSON.stringify({ content: [{ text, type: "text" }], event_type: "input" }),
      );

      return true;
    },
    setMuted: (muted: boolean) => {
      for (const { track } of peer.getSenders()) {
        if (track) {
          track.enabled = !muted;
        }
      }
    },
  };
}
