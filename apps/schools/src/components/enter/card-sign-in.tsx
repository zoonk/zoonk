"use client";

import { StepPage } from "@/components/setup/step-page";
import { enterWithCardAction } from "@/lib/student-actions";
import { Spinner } from "@zoonk/ui/components/spinner";
import { useBrowserValue } from "@zoonk/ui/hooks/use-browser-value";
import { useExtracted } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { AdultHere, useAdultHere } from "./adult-here";
import { AskTeacher } from "./ask-teacher";
import { DeviceStep } from "./device-step";
import { OtherWays } from "./enter-rows";
import { useCardCamera } from "./use-card-camera";
import { type EnterProblem, useEnter } from "./use-enter";

function readAddress(): string | null {
  return location.hash.slice(1) || null;
}

function Opening() {
  const t = useExtracted();

  return (
    <main className="flex min-h-dvh items-center justify-center" role="status">
      <Spinner className="size-10" />
      <span className="sr-only">{t("Signing you in")}</span>
    </main>
  );
}

function CardCamera({ isOn, onCard }: { isOn: boolean; onCard: (link: string) => void }) {
  const t = useExtracted();
  const { ref, state } = useCardCamera({ isOn, onCard });

  return (
    <StepPage title={t("Show me your card")}>
      {state === "blocked" ? (
        <p className="text-muted-foreground" role="status">
          {t("The camera is off here. Turn it on in your browser, or use your class’s code.")}
        </p>
      ) : (
        <div className="bg-muted relative mx-auto aspect-square w-full max-w-sm overflow-hidden rounded-3xl">
          {/* oxlint-disable-next-line jsx-a11y/media-has-caption -- A live picture with no sound. */}
          <video
            aria-label={t("What the camera sees")}
            className="size-full object-cover"
            muted
            playsInline
            ref={ref}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-[18%] rounded-2xl border-4 border-white/90 shadow-[0_0_0_100vmax_rgb(0_0_0/0.35)]"
          />
        </div>
      )}
      <OtherWays showsCamera={false} showsCode />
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
      enter(() => enterWithCardAction({ isSharedDevice: null, link }));
    }
  }, [adult, enter, link]);

  if (adult) {
    return <AdultHere name={adult} onEnded={onEnded} />;
  }

  if (problem === "askDevice" && link) {
    return (
      <DeviceStep
        isEntering={false}
        onPicked={(isSharedDevice) => enter(() => enterWithCardAction({ isSharedDevice, link }))}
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

  return link ? <Opening /> : <CardCamera isOn onCard={setLink} />;
}

/** A card is all a child needs: read by this page's camera, or by the phone's own, which opens it. */
export function CardSignIn(props: { adult: string | null }) {
  const isHere = useBrowserValue(
    () => true,
    () => false,
  );

  return isHere ? <CardFlow {...props} /> : <Opening />;
}
