"use client";

import { Button } from "@zoonk/ui/components/button";
import { Spinner } from "@zoonk/ui/components/spinner";
import { cn } from "@zoonk/ui/lib/utils";
import { CameraIcon, CameraOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type CameraState } from "./use-camera";

/** What stands where the picture would be. */
function CameraNotice({ onRetry, state }: { onRetry: () => void; state: CameraState }) {
  const t = useExtracted();

  if (state === "live") {
    return null;
  }

  const isAsking = state === "asking";

  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-8 text-center">
      {isAsking ? (
        <Spinner className="size-6" />
      ) : (
        <CameraOffIcon aria-hidden="true" className="size-7" />
      )}
      <p className="max-w-72 text-base font-medium text-balance" role="status">
        {isAsking && <span className="sr-only">{t("Opening the camera")}</span>}
        {state === "refused" &&
          t("Let this site use the camera in your browser’s settings, then try again.")}
        {state === "missing" && t("No camera here")}
        {state === "lost" && t("The camera stopped")}
      </p>
      {(state === "lost" || state === "refused") && (
        <Button onClick={onRetry} size="lg" variant="secondary">
          <CameraIcon aria-hidden="true" data-icon="inline-start" />
          {t("Try again")}
        </Button>
      )}
    </div>
  );
}

/** The camera, filling whatever holds it, with what's drawn over it. It only shows what it sees. */
export function CameraView({
  children,
  className,
  label,
  onRetry,
  state,
  videoRef,
}: {
  children?: React.ReactNode;
  className?: string;
  label: string;
  onRetry: () => void;
  state: CameraState;
  videoRef: React.RefObject<HTMLVideoElement | null>;
}) {
  return (
    <div
      className={cn("dark text-foreground relative overflow-hidden bg-neutral-900", className)}
      data-camera={state}
      data-slot="camera"
    >
      {/* oxlint-disable-next-line jsx-a11y/media-has-caption -- It's the room, live and with no sound. */}
      <video
        aria-label={label}
        className={cn("absolute inset-0 size-full object-cover", state !== "live" && "invisible")}
        muted
        playsInline
        ref={videoRef}
      />
      {state === "live" && children}
      <CameraNotice onRetry={onRetry} state={state} />
    </div>
  );
}
