import { getSourceUploadPathname } from "@zoonk/utils/user-blobs";
import {
  BufferTarget,
  EncodedPacket,
  EncodedVideoPacketSource,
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

/** A clip whose frames nobody decodes here. */
export async function clipOf(seconds: number): Promise<Buffer> {
  const output = new Output({ format: new WebMOutputFormat(), target: new BufferTarget() });
  const frames = new EncodedVideoPacketSource("vp8");
  output.addVideoTrack(frames);
  await output.start();

  const decoderConfig = { codec: "vp8", codedHeight: SHAPE.height, codedWidth: SHAPE.width };

  for (let second = 0; second < seconds; second += 1) {
    const frame = new EncodedPacket(new Uint8Array([second]), "key", second, 1);
    // oxlint-disable-next-line no-await-in-loop -- Frames go in order.
    await frames.add(frame, { decoderConfig });
  }

  await output.finalize();
  return Buffer.from(output.target.buffer ?? new ArrayBuffer());
}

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

  const blobs = keepPrivateBlobsInMemory(
    Object.fromEntries(
      placed.map(({ bytes, pathname }) => [pathname, { bytes, contentType: "image/png" }]),
    ),
  );

  return { blobs, sent: Object.fromEntries(placed.map(({ name, pathname }) => [name, pathname])) };
}

/** A real picture of the company's, ready for a screen. */
export async function attachedShot(organizationId: string) {
  const { blobs, sent } = sendFiles(organizationId, { picture: await shot() });
  const added = await addAttachment({ input: sent, organizationId });

  if (added.status !== "added") {
    throw new Error(`Expected a picture, got ${added.status}`);
  }

  return { ...added.attachment, blobs };
}
