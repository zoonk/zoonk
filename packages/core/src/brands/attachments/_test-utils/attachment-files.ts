import { getSourceUploadPathname } from "@zoonk/utils/user-blobs";
import {
  BufferTarget,
  EncodedPacket,
  EncodedVideoPacketSource,
  Mp4OutputFormat,
  Output,
  WebMOutputFormat,
} from "mediabunny";
import sharp from "sharp";
import { keepPrivateBlobsInMemory } from "../../../_test-utils/blob-uploads";
import { addAttachment } from "../add-attachment";

const SHAPE = { height: 800, width: 1000 };

export function shot({ height = SHAPE.height, width = SHAPE.width } = {}): Promise<Buffer> {
  return sharp({ create: { background: "#446", channels: 3, height, width } })
    .png()
    .toBuffer();
}

/** A clip whose frames nobody decodes here. `cut`: how much of its start is hidden, and still there. */
export async function clipOf(seconds: number, { cut = 0 } = {}): Promise<Buffer> {
  const output = new Output({
    format: cut > 0 ? new Mp4OutputFormat() : new WebMOutputFormat(),
    target: new BufferTarget(),
  });

  const frames = new EncodedVideoPacketSource("vp8");
  output.addVideoTrack(frames);
  await output.start();

  const decoderConfig = { codec: "vp8", codedHeight: SHAPE.height, codedWidth: SHAPE.width };

  for (let second = 0; second < seconds; second += 1) {
    const frame = new EncodedPacket(new Uint8Array([second]), "key", second - cut, 1);
    // oxlint-disable-next-line no-await-in-loop -- Frames go in order.
    await frames.add(frame, { decoderConfig });
  }

  await output.finalize();
  return Buffer.from(output.target.buffer ?? new ArrayBuffer());
}

/** Where a clip keeps how many ticks a second has, and how many of them it plays. */
const TICKS = { inMovie: 16, inTrack: 24 };

/** The clip as an editor saves one with a part deleted: every frame stays, and less of it plays. */
export function playingOnly(seconds: number, clip: Buffer): Buffer {
  const perSecond = clip.readUInt32BE(clip.indexOf("mvhd") + TICKS.inMovie);
  const shorter = Buffer.from(clip);
  shorter.writeUInt32BE(seconds * perSecond, clip.indexOf("tkhd") + TICKS.inTrack);
  return shorter;
}

/** Every file a test sent or kept, as the real store has them all. */
const store = { blobs: new Map<string, { bytes: Uint8Array; contentType: string }>() };

export const storedFiles = () => store.blobs;

/** What someone on `organizationId`'s team sent to our storage, one place for each file. */
export function sendFiles<Name extends string>(
  organizationId: string,
  files: Record<Name, Uint8Array>,
): { blobs: ReturnType<typeof keepPrivateBlobsInMemory>; sent: Record<string, string> } {
  const placed = Object.entries<Uint8Array>(files).map(([name, bytes]) => ({
    bytes,
    name,
    pathname: getSourceUploadPathname({ fileName: "shot.png", userId: organizationId }),
  }));

  const blobs = keepPrivateBlobsInMemory({
    ...Object.fromEntries(store.blobs),
    ...Object.fromEntries(
      placed.map(({ bytes, pathname }) => [pathname, { bytes, contentType: "image/png" }]),
    ),
  });

  store.blobs = blobs;

  return { blobs, sent: Object.fromEntries(placed.map(({ name, pathname }) => [name, pathname])) };
}

/** Real pictures of the company's, ready for its screens. */
export async function attachShots(organizationId: string, count: number): Promise<string[]> {
  const picture = await shot();

  const { sent } = sendFiles(
    organizationId,
    Object.fromEntries(Array.from({ length: count }, (_, index) => [`shot${index}`, picture])),
  );

  const added = await Promise.all(
    Object.values(sent).map((pathname) =>
      addAttachment({ input: { picture: pathname }, organizationId }),
    ),
  );

  return added.map((one) => {
    if (one.status !== "added") {
      throw new Error(`Expected a picture, got ${one.status}`);
    }

    return one.attachment.id;
  });
}
