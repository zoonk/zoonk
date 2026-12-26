"use client";

import { use, useEffect, useRef } from "react";
import { SceneContext } from "./scene";

export type CameraState = "asking" | "live" | "lost" | "missing" | "refused";

/** Stands in for the app's own camera (`tsconfig.json`): always on, looking at a drawing. */
export function useCamera(_camera: { isOn: boolean }): {
  retry: () => void;
  state: CameraState;
  videoRef: React.RefObject<HTMLVideoElement | null>;
} {
  const { picture } = use(SceneContext);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.poster = picture;
    }
  }, [picture]);

  return { retry: () => null, state: "live", videoRef };
}
