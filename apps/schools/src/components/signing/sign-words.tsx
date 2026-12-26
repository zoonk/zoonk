"use client";

import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useSigningChoice } from "./signing-choice";
import { FRAME_NEWS, TRANSLATOR_PAGES } from "./translator-page";
import { writeFractions } from "./written-fractions";

type News = (typeof FRAME_NEWS)[number];

/** Long enough for its 20 megabytes on a slow connection. */
const PATIENCE_MS = 90_000;

function isNews(data: unknown): data is News {
  return FRAME_NEWS.some((news) => news === data);
}

type Choice = NonNullable<ReturnType<typeof useSigningChoice>>;

function Signer({
  choice: {
    isOpen,
    setIsOpen,
    signing: { name, translator },
  },
  words,
}: {
  choice: Choice;
  words: string | null;
}) {
  const t = useExtracted();
  const frame = useRef<HTMLIFrameElement>(null);
  const [isLoaded, setIsLoaded] = useState(isOpen);
  const [state, setState] = useState<"failed" | "loading" | "signing">("loading");

  const hear = useEffectEvent(({ data, source }: MessageEvent<unknown>) => {
    if (source !== frame.current?.contentWindow || !isNews(data)) {
      return;
    }

    if (data === "closed") {
      setIsOpen(false);
      return;
    }

    setState(data);
  });

  useEffect(() => {
    globalThis.addEventListener("message", hear);
    return () => globalThis.removeEventListener("message", hear);
  }, []);

  const signNow = () => {
    if (isOpen && words) {
      // The frame has no origin to name, and what it gets is nobody's secret.
      frame.current?.contentWindow?.postMessage(words, "*");
    }
  };

  const onChange = useEffectEvent(signNow);

  useEffect(() => {
    if (isOpen && words) {
      onChange();
    }
  }, [isOpen, words]);

  useEffect(() => {
    if (!isOpen || state !== "loading") {
      return;
    }

    const timer = setTimeout(() => setState("failed"), PATIENCE_MS);
    return () => clearTimeout(timer);
  }, [isOpen, state]);

  const toggle = () => {
    // One that failed is asked for again from nothing.
    if (state === "failed") {
      setState("loading");
      setIsLoaded(false);
      setIsOpen(false);
      return;
    }

    setIsLoaded(true);
    setIsOpen(!isOpen);
  };

  return (
    <>
      {words && (
        <Button
          aria-pressed={isOpen}
          className="aria-pressed:bg-muted"
          lang="pt"
          onClick={toggle}
          size="bar"
          variant="ghost"
        >
          {name}
        </Button>
      )}
      {isLoaded &&
        createPortal(
          <div
            aria-busy={state === "loading"}
            className={cn(
              "fixed inset-e-2 bottom-24 z-40 h-98 w-70 max-sm:origin-bottom-right max-sm:scale-80",
              !(isOpen && words) && "invisible",
            )}
          >
            <iframe
              // Drawn for light: said here too, or a browser puts a white box behind it in dark.
              className="size-full scheme-light"
              onLoad={signNow}
              ref={frame}
              referrerPolicy="no-referrer"
              sandbox="allow-scripts"
              srcDoc={TRANSLATOR_PAGES[translator]}
              title={name}
            />
            {state === "failed" && (
              <p
                className="bg-background ring-border absolute inset-x-2 bottom-2 rounded-lg p-3 text-sm ring-1"
                role="status"
              >
                {t("It didn’t open. Check the connection and try again.")}
              </p>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}

/**
 * Signs the words of what's on screen, for a student who turned it on. The translator loads on the first press
 * and never before, since it's heavy, and then stays for the visit: a browser keeps none of its files for a
 * frame that belongs to nobody. While it's open it follows the page.
 */
export function SignWords({
  words,
}: {
  /** Only words of ours. Null while there's nothing to sign. */
  words: string | null;
}) {
  const choice = useSigningChoice();

  return (
    choice?.isOn && (
      <Signer choice={choice} words={words && choice.isMath ? writeFractions(words) : words} />
    )
  );
}
