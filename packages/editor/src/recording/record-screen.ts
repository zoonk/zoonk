/** What this browser can record its screen as, best first. */
const TYPES = ["video/mp4;codecs=avc1", "video/webm;codecs=vp9", "video/webm"];

export function canRecordScreen(): boolean {
  return (
    typeof MediaRecorder !== "undefined" &&
    typeof navigator.mediaDevices?.getDisplayMedia === "function"
  );
}

export type ScreenRecording = {
  /** The recording, once it stops: here, from the browser's own bar, or at the longest we take. */
  done: Promise<File>;
  stop: () => void;
};

/** Records the screen or window someone picks. Null when they picked none. */
export async function recordScreen({
  longestMs,
}: {
  longestMs: number;
}): Promise<ScreenRecording | null> {
  const stream = await navigator.mediaDevices
    .getDisplayMedia({ audio: false, video: { frameRate: 30 } })
    // oxlint-disable-next-line zoonk/no-silent-catch -- They closed the browser's picker, which is an answer.
    .catch(() => null);

  if (!stream) {
    return null;
  }

  const mimeType = TYPES.find((type) => MediaRecorder.isTypeSupported(type));
  const recorder = new MediaRecorder(stream, { mimeType });
  const parts: Blob[] = [];

  const stop = () => {
    if (recorder.state !== "inactive") {
      recorder.stop();
    }
  };

  const timer = setTimeout(stop, longestMs);

  const done = new Promise<File>((resolve) => {
    recorder.addEventListener("dataavailable", ({ data }) => parts.push(data));

    recorder.addEventListener("stop", () => {
      clearTimeout(timer);
      stream.getTracks().forEach((track) => track.stop());
      const type = recorder.mimeType.split(";")[0] ?? "video/webm";
      resolve(new File(parts, "recording", { type }));
    });
  });

  stream.getVideoTracks()[0]?.addEventListener("ended", stop);
  recorder.start();
  return { done, stop };
}
