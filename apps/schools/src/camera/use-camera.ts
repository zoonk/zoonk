"use client";

import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAwake } from "./use-awake";

/**
 * `lost` is a camera that stopped by itself: a call came in, another app took it or the phone got hot.
 * `refused` is the browser's no, which only the person can undo.
 */
export type CameraState = "asking" | "live" | "lost" | "missing" | "refused";

const PICTURE = {
  facingMode: { ideal: "environment" },
  frameRate: { ideal: 30 },
  height: { ideal: 1080 },
  width: { ideal: 1920 },
} as const satisfies MediaTrackConstraints;

function readFailure(error: Error): CameraState {
  if (error.name === "NotAllowedError" || error.name === "SecurityError") {
    return "refused";
  }

  return error.name === "NotFoundError" || error.name === "OverconstrainedError"
    ? "missing"
    : "lost";
}

/**
 * The back camera in a `video`, for cards and for sheets. Nothing it sees is kept or sent. It's off while
 * `isOn` is false and while the page is out of sight, and comes back by itself after a locked screen or a
 * call.
 */
export function useCamera({ isOn }: { isOn: boolean }): {
  retry: () => void;
  state: CameraState;
  videoRef: React.RefObject<HTMLVideoElement | null>;
} {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<CameraState>("asking");
  const [isSeen, setIsSeen] = useState(true);
  const hasStopped = state !== "asking" && state !== "live";

  useEffect(() => {
    const look = () => {
      const isVisible = document.visibilityState === "visible";
      setIsSeen(isVisible);

      if (isVisible) {
        setState("asking");
      }
    };

    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, []);

  useEffect(() => {
    if (!isOn || !isSeen || hasStopped) {
      return;
    }

    const closing = new AbortController();
    const video = videoRef.current;
    let stream: MediaStream | null = null;

    const open = async () => {
      // An address without a certificate has no `mediaDevices` at all.
      if (!("mediaDevices" in navigator)) {
        setState("missing");
        return;
      }

      const { data, error } = await safeAsync(() =>
        navigator.mediaDevices.getUserMedia({ audio: false, video: PICTURE }),
      );

      if (closing.signal.aborted) {
        data?.getTracks().forEach((track) => track.stop());
        return;
      }

      if (error || !data || !video) {
        setState(error ? readFailure(error) : "lost");
        return;
      }

      stream = data;

      data.getVideoTracks().forEach((track) => {
        track.addEventListener("ended", () => setState("lost"), { signal: closing.signal });
      });

      video.srcObject = data;
      const { error: stopped } = await safeAsync(() => video.play());

      if (stopped) {
        logWarning("The camera opened and its picture didn't start:", stopped);
      }

      // It may have stopped while it was starting.
      if (!closing.signal.aborted) {
        setState("live");
      }
    };

    void open();

    return () => {
      closing.abort();
      stream?.getTracks().forEach((track) => track.stop());

      if (video) {
        video.srcObject = null;
      }
    };
  }, [hasStopped, isOn, isSeen]);

  useAwake(isOn && isSeen && state === "live");

  const retry = useCallback(() => setState("asking"), []);

  return { retry, state, videoRef };
}
