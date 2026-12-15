import {
  BufferSource,
  BufferTarget,
  EncodedAudioPacketSource,
  EncodedPacketSink,
  Input,
  OggOutputFormat,
  Output,
  WEBM,
} from "mediabunny";

/** MAI takes Opus in Ogg. Copy the primary track that core checked, without decoding it. */
export async function wrapOpusInOgg(audio: Uint8Array): Promise<Uint8Array> {
  using input = new Input({ formats: [WEBM], source: new BufferSource(audio) });
  const track = await input.getPrimaryAudioTrack();
  const decoderConfig = await track?.getDecoderConfig();

  if (!track || decoderConfig?.codec !== "opus") {
    throw new Error("Expected a WebM recording with Opus audio");
  }

  const output = new Output({ format: new OggOutputFormat(), target: new BufferTarget() });
  const source = new EncodedAudioPacketSource("opus");
  output.addAudioTrack(source, { decoderConfig });
  await output.start();

  for await (const packet of new EncodedPacketSink(track).packets()) {
    // WebM rounds the encoder delay to milliseconds. Keep the exact pre-skip in OpusHead.
    await source.add(packet.clone({ timestamp: Math.max(0, packet.timestamp) }));
  }

  await output.finalize();

  if (!output.target.buffer) {
    throw new Error("Could not wrap the recording in Ogg");
  }

  return new Uint8Array(output.target.buffer);
}
