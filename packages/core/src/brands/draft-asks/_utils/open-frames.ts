import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import sharp from "sharp";
import { FRAME_EDGES } from "../contract";
import { type RecordingFrames, unpackFrames } from "../recording-frames";

/** Rounding a phone's shape can add a pixel or two. */
const SLACK = 4;

export type OpenedFrames = Pick<RecordingFrames, "seconds"> & {
  frames: { data: Uint8Array; mediaType: "image/jpeg"; second: number }[];
};

/** What a model pays attention to grows with a picture's size, so a larger one than we ask for is refused. */
async function isFrame(data: Uint8Array): Promise<boolean> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- The person hears that this video can't be used.
  const { data: read } = await safeAsync(() => sharp(data).metadata());

  return (
    read?.format === "jpeg" &&
    Math.min(read.width, read.height) <= FRAME_EDGES.short + SLACK &&
    Math.max(read.width, read.height) <= FRAME_EDGES.long + SLACK
  );
}

/** The moments a device sent, or null when any of them isn't a picture we asked for. */
export async function openFrames(bytes: Uint8Array): Promise<OpenedFrames | null> {
  const recording = unpackFrames(bytes);

  if (!recording) {
    return null;
  }

  const frames = recording.frames.map(({ jpeg, second }) => ({
    data: new Uint8Array(Buffer.from(jpeg, "base64")),
    mediaType: "image/jpeg" as const,
    second,
  }));

  const areFrames = await Promise.all(frames.map(({ data }) => isFrame(data)));
  return areFrames.every(Boolean) ? { frames, seconds: recording.seconds } : null;
}
