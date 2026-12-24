"use client";

import { useEffect, useRef, useState } from "react";

const LOOK_EVERY_MS = 150;
/** What the reader gets: the middle of the picture, as large as a cheap tablet reads in a blink. */
const SIDE = 480;

/** The signed part of a card's address, whichever of our addresses it was printed for. */
export function readCardLink(text: string): string | null {
  const url = URL.canParse(text) ? new URL(text) : null;
  return url?.pathname.endsWith("/card") && url.hash.length > 1 ? url.hash.slice(1) : null;
}

function drawMiddle(video: HTMLVideoElement, canvas: HTMLCanvasElement): ImageData | null {
  const { videoHeight, videoWidth } = video;
  const side = Math.min(videoHeight, videoWidth);
  const context = canvas.getContext("2d", { willReadFrequently: true });

  if (side === 0 || !context) {
    return null;
  }

  const [x, y] = [(videoWidth - side) / 2, (videoHeight - side) / 2];
  context.drawImage(video, x, y, side, side, 0, 0, SIDE, SIDE);
  return context.getImageData(0, 0, SIDE, SIDE);
}

/**
 * Looks at the camera until a card is in front of it. Each picture is read on this device and dropped: none
 * is kept or sent.
 */
export function useCardCamera({ isOn, onCard }: { isOn: boolean; onCard: (link: string) => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<"blocked" | "starting" | "watching">("starting");
  const onCardRef = useRef(onCard);

  useEffect(() => {
    onCardRef.current = onCard;
  });

  useEffect(() => {
    if (!isOn) {
      return;
    }

    const left = new AbortController();
    const canvas = document.createElement("canvas");
    canvas.width = SIDE;
    canvas.height = SIDE;

    async function watch() {
      const [stream, { decodeQR }] = await Promise.all([
        navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: "environment", height: { ideal: 720 }, width: { ideal: 1280 } },
        }),
        import("qr/decode.js"),
      ]);

      const stop = () => stream.getTracks().forEach((track) => track.stop());
      const video = ref.current;

      if (left.signal.aborted || !video) {
        stop();
        return;
      }

      left.signal.addEventListener("abort", stop);
      video.srcObject = stream;
      await video.play();
      setState("watching");

      const look = () => {
        const picture = drawMiddle(video, canvas);

        try {
          const link = picture && readCardLink(decodeQR(picture));

          if (link) {
            left.abort();
            onCardRef.current(link);
            return;
          }
        } catch {
          // No square in this picture. The next one is a blink away.
        }

        timers.add(setTimeout(look, LOOK_EVERY_MS));
      };

      look();
    }

    const timers = new Set<ReturnType<typeof setTimeout>>();
    left.signal.addEventListener("abort", () => timers.forEach((timer) => clearTimeout(timer)));

    watch().catch(() => {
      if (!left.signal.aborted) {
        setState("blocked");
      }
    });

    return () => left.abort();
  }, [isOn]);

  return { ref, state };
}
