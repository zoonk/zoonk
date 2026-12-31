"use client";

import { CameraView } from "@/camera/camera-view";
import { readFrames } from "@/camera/read-frames";
import { useCamera } from "@/camera/use-camera";
import { StepPage } from "@/components/setup/step-page";
import { sendCard } from "@/lib/enter/enter-requests";
import { Spinner } from "@zoonk/ui/components/spinner";
import { useBrowserValue } from "@zoonk/ui/hooks/use-browser-value";
import { useExtracted } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { getKindPicture } from "../look/kind-stickers";
import { AdultHere, useAdultHere } from "./adult-here";
import { AskTeacher } from "./ask-teacher";
import { DeviceStep } from "./device-step";
import { OtherWays } from "./enter-rows";
import { type EnterProblem, useEnter } from "./use-enter";

function readAddress(): string | null {
  return location.hash.slice(1) || null;
}

function Opening() {
  const t = useExtracted();

  return (
    <main className="flex min-h-dvh items-center justify-center" role="status">
      <Spinner aria-hidden="true" className="size-10" />
      <span className="sr-only">{t("Logging you in")}</span>
    </main>
  );
}

function CardCamera({ onCard }: { onCard: (link: string) => void }) {
  const t = useExtracted();
  const { retry, state, videoRef } = useCamera({ isOn: true });

  useEffect(() => {
    const video = videoRef.current;

    if (state !== "live" || !video) {
      return;
    }

    const stopping = new AbortController();

    const worker = new Worker(new URL("../../camera/sign-in.worker.ts", import.meta.url), {
      type: "module",
    });

    void readFrames<string | null>({
      onReading(link) {
        if (link) {
          stopping.abort();
          onCard(link);
        }
      },
      signal: stopping.signal,
      video,
      worker,
    });

    return () => {
      stopping.abort();
      worker.terminate();
    };
  }, [onCard, state, videoRef]);

  return (
    <StepPage picture={getKindPicture("loginCard")} title={t("Show me your card")}>
      <CameraView
        className="mx-auto aspect-square w-full max-w-sm rounded-3xl"
        label={t("What the camera sees")}
        onRetry={retry}
        state={state}
        videoRef={videoRef}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-[18%] rounded-2xl border-4 border-white/90 shadow-[0_0_0_100vmax_rgb(0_0_0/0.35)]"
        />
      </CameraView>
      <OtherWays showsCamera={false} showsCode showsEmail />
    </StepPage>
  );
}

function CardFlow({ adult: signedIn }: { adult: string | null }) {
  const { adult, onEnded } = useAdultHere(signedIn);
  const [link, setLink] = useState(readAddress);
  const [problem, setProblem] = useState<EnterProblem | null>(null);
  const { enter } = useEnter({ onStatus: setProblem });
  const sentRef = useRef<string | null>(null);

  useEffect(() => {
    // Out of the address at once, so Back never has it.
    const forget = () => history.replaceState(history.state, "", location.pathname);

    const onOpened = () => {
      if (readAddress()) {
        setProblem(null);
        setLink(readAddress());
        forget();
      }
    };

    forget();
    globalThis.addEventListener("hashchange", onOpened);
    return () => globalThis.removeEventListener("hashchange", onOpened);
  }, []);

  // Sent by itself: a child who showed their card has nothing left to press.
  useEffect(() => {
    if (link && adult === null && sentRef.current !== link) {
      sentRef.current = link;
      enter(() => sendCard({ isSharedDevice: null, link }));
    }
  }, [adult, enter, link]);

  if (adult) {
    return <AdultHere name={adult} onEnded={onEnded} />;
  }

  if (problem === "askDevice" && link) {
    return (
      <DeviceStep
        isEntering={false}
        onPicked={(isSharedDevice) => enter(() => sendCard({ isSharedDevice, link }))}
      />
    );
  }

  if (problem) {
    return (
      <AskTeacher
        hasLeft={problem === "schoolLeft"}
        onBack={() => {
          setProblem(null);
          setLink(null);
        }}
      />
    );
  }

  return link ? <Opening /> : <CardCamera onCard={setLink} />;
}

/** A card is all a child needs: read by this page's camera, or by the phone's own, which opens it. */
export function CardSignIn(props: { adult: string | null }) {
  const isHere = useBrowserValue(
    () => true,
    () => false,
  );

  return isHere ? <CardFlow {...props} /> : <Opening />;
}
