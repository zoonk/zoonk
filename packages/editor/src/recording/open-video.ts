/** A video on this device, open to take pictures from. Null when this browser can't read it. */
export async function openVideo(file: Blob) {
  const { ALL_FORMATS, BlobSource, Input } = await import("mediabunny");
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
  const track = await input.getPrimaryVideoTrack();

  if (!track || !(await track.canDecode())) {
    input.dispose();
    return null;
  }

  return { input, [Symbol.dispose]: () => input.dispose(), track };
}
