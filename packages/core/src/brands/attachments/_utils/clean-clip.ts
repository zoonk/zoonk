import "server-only";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import {
  BufferSource,
  BufferTarget,
  type EncodedPacket,
  EncodedPacketSink,
  EncodedVideoPacketSource,
  Input,
  type InputVideoTrack,
  MP4,
  Mp4OutputFormat,
  Output,
  WEBM,
  WebMOutputFormat,
} from "mediabunny";
import { ATTACHMENT_LIMITS } from "../contract";

export type CleanClip = {
  bytes: Buffer;
  contentType: "video/mp4" | "video/webm";
  durationMs: number;
  ending: "mp4" | "webm";
  height: number;
  width: number;
};

/** What every browser and app a lesson plays in can show. */
const FORMATS = {
  avc: { contentType: "video/mp4", ending: "mp4" },
  vp8: { contentType: "video/webm", ending: "webm" },
  vp9: { contentType: "video/webm", ending: "webm" },
} as const;

type ClipCodec = keyof typeof FORMATS;

function isClipCodec(codec: string | null): codec is ClipCodec {
  return codec !== null && Object.hasOwn(FORMATS, codec);
}

/** Ten seconds at 240 frames a second. */
const MAX_FRAMES = 2400;

type Frames = { packets: EncodedPacket[]; status: "read" } | { status: "clipTooLong" };

/**
 * Stops at the first frame past what a clip may hold: a crafted file can point thousands of frames
 * at the same bytes, so its own size doesn't bound what they open to.
 */
async function readFrames(track: InputVideoTrack): Promise<Frames> {
  const packets: EncodedPacket[] = [];
  let bytes = 0;

  for await (const packet of new EncodedPacketSink(track).packets()) {
    bytes += packet.byteLength;
    packets.push(packet);

    const [first = packet] = packets;
    const playedMs = (packet.timestamp - first.timestamp) * MS_PER_SECOND;

    if (
      packets.length > MAX_FRAMES ||
      bytes > ATTACHMENT_LIMITS.clipBytes ||
      playedMs > ATTACHMENT_LIMITS.clipMs
    ) {
      return { status: "clipTooLong" };
    }
  }

  return { packets, status: "read" };
}

/** The frames as they were sent, in a new file with no sound and nothing the camera wrote. */
async function copyFrames({
  codec,
  packets,
  track,
}: {
  codec: ClipCodec;
  packets: readonly EncodedPacket[];
  track: InputVideoTrack;
}): Promise<{ bytes: Buffer; durationMs: number } | null> {
  const [decoderConfig, rotation] = await Promise.all([
    track.getDecoderConfig(),
    track.getRotation(),
  ]);

  if (packets.length === 0 || !decoderConfig) {
    return null;
  }

  const format =
    FORMATS[codec].ending === "mp4"
      ? new Mp4OutputFormat({ fastStart: "in-memory" })
      : new WebMOutputFormat();

  const output = new Output({ format, target: new BufferTarget() });
  const frames = new EncodedVideoPacketSource(codec);
  output.addVideoTrack(frames, { rotation });
  await output.start();

  const starts = Math.min(...packets.map(({ timestamp }) => timestamp));
  const ends = Math.max(...packets.map(({ duration, timestamp }) => timestamp + duration));

  for (const packet of packets) {
    // oxlint-disable-next-line no-await-in-loop -- Frames go in the order they're decoded in.
    await frames.add(packet.clone({ timestamp: packet.timestamp - starts }), { decoderConfig });
  }

  await output.finalize();

  return output.target.buffer
    ? {
        bytes: Buffer.from(output.target.buffer),
        durationMs: Math.round((ends - starts) * MS_PER_SECOND),
      }
    : null;
}

async function readClip(input: Input): Promise<CleanClip | { status: "clipTooLong" } | null> {
  const track = await input.getPrimaryVideoTrack();
  const codec = track ? await track.getCodec() : null;

  if (!track || !isClipCodec(codec)) {
    return null;
  }

  const frames = await readFrames(track);

  if (frames.status !== "read") {
    return frames;
  }

  const [copied, height, width] = await Promise.all([
    copyFrames({ codec, packets: frames.packets, track }),
    track.getDisplayHeight(),
    track.getDisplayWidth(),
  ]);

  return copied && { ...FORMATS[codec], ...copied, height, width };
}

export async function cleanClip(
  bytes: Uint8Array,
): Promise<CleanClip | { status: "clipTooLong" | "clipUnreadable" }> {
  if (bytes.byteLength > ATTACHMENT_LIMITS.clipBytes) {
    return { status: "clipTooLong" };
  }

  using input = new Input({ formats: [MP4, WEBM], source: new BufferSource(bytes) });
  // oxlint-disable-next-line zoonk/no-silent-catch -- The person hears that this file can't be used.
  const { data: clip } = await safeAsync(() => readClip(input));

  if (!clip || "status" in clip) {
    return clip ?? { status: "clipUnreadable" };
  }

  return clip.durationMs > ATTACHMENT_LIMITS.clipMs ? { status: "clipTooLong" } : clip;
}
