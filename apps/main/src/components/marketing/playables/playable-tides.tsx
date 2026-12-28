"use client";

import { createSharedImport } from "@zoonk/utils/shared-import";
import { PlayIcon, RotateCcwIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import dynamic from "next/dynamic";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { type TidesBoard as TidesBoardComponent } from "./tides-board";
import {
  HALF_DAY,
  STILL_PLACE,
  TIDE_HOURS,
  UNTRIED,
  getTide,
  hourOfPlace,
  placeOfHour,
} from "./tides-hours";

const importBoard = createSharedImport<{ TidesBoard: typeof TidesBoardComponent }>();

const TidesBoard = dynamic(
  () => importBoard(() => import("./tides-board")).then((mod) => mod.TidesBoard),
  { ssr: false },
);

/** How far below the screen the drawing starts to load, so it's there before the visitor is. */
const LOAD_AHEAD = "0px 0px 800px";

function useIsNear() {
  const ref = useRef<HTMLDivElement>(null);
  const [isNear, setIsNear] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setIsNear(true);
          observer.disconnect();
        }
      },
      { rootMargin: LOAD_AHEAD },
    );

    if (ref.current) {
      observer.observe(ref.current);
    }

    return () => observer.disconnect();
  }, []);

  return { isNear, ref };
}

function useTidesWords() {
  const t = useExtracted("homePlay");

  return useMemo(
    () => ({
      beach: t({
        description:
          "On a small drawing of the Earth and the Moon in a lesson on tides, beside a beach umbrella. As short as it can be.",
        message: "your beach",
      }),
      earth: t({
        description: "The planet's name inside a small circle, in a lesson on tides.",
        message: "Earth",
      }),
      high: t({
        description: "Stamped on a small drawing in a lesson on tides. As short as it can be.",
        message: "high tide",
      }),
      low: t({
        description: "Stamped on a small drawing in a lesson on tides. As short as it can be.",
        message: "low tide",
      }),
      moon: t({
        description: "The Moon's name under it, on a small drawing in a lesson on tides.",
        message: "Moon",
      }),
      times: TIDE_HOURS.map((hour) =>
        hour === 0
          ? t({
              description:
                "On a small drawing in a lesson on tides: the time it starts at, before “1 h later”, “2 h later”.",
              message: "now",
            })
          : t({
              description:
                "On a small drawing in a lesson on tides: hours since it started. “h” is the symbol for hours.",
              message: "{hours} h later",
              values: { hours: String(hour) },
            }),
      ),
    }),
    [t],
  );
}

/** What the lesson says about where the beach is, and what to try next. */
function useTidesTelling(place: number): { ask?: string; line: string; word?: string } {
  const t = useExtracted("homePlay");

  const findLow = t({
    description: "What to do on a drawing of the Earth and the Moon, in a lesson on tides.",
    message: "Now drag the beach around the Earth to find low tide.",
  });

  if (place === STILL_PLACE) {
    return {
      ask: t({
        description:
          "What to do on a drawing of the Earth and the Moon, over the button “Pull the water”.",
        message: "Press the button and watch the water.",
      }),
      line: t({
        description: "Under a drawing of a beach on the Earth, in a lesson on tides.",
        message: "Your beach is facing the Moon.",
      }),
    };
  }

  const hour = hourOfPlace(place);
  const tide = getTide(hour);

  if (tide === "low") {
    return {
      ask: t({
        description: "What to do next on a drawing of the tides, once low tide was found.",
        message: "Keep going. Can you find another high tide?",
      }),
      line: t("The Earth turned and carried your beach out of the deep water."),
      word: t("Low tide"),
    };
  }

  if (tide === null) {
    return {
      ask: hour < HALF_DAY / 2 ? findLow : undefined,
      line: t("The Earth is turning, and your beach goes with it."),
    };
  }

  return Math.abs(hour - HALF_DAY) <= 1
    ? {
        line: t(
          "The sea is deeper on the far side too. That’s why most beaches get two high tides a day.",
        ),
        word: t("High tide again"),
      }
    : {
        ask: findLow,
        line: t("The Moon pulls the sea toward it, so the water rises on your beach."),
        word: t("High tide"),
      };
}

/** A piece of a real lesson: press, watch the drawing move, then move the one thing that decides it. */
export function PlayableTides() {
  const t = useExtracted("homePlay");
  const titleId = useId();
  const words = useTidesWords();
  const { isNear, ref } = useIsNear();
  const [last, setLast] = useState(UNTRIED);
  const [isPulling, setIsPulling] = useState(false);

  const [wasPulled, setWasPulled] = useState(false);
  const { ask, line, word } = useTidesTelling(isPulling && !wasPulled ? STILL_PLACE : last.place);

  const pull = () => {
    if (isPulling) {
      return;
    }

    setIsPulling(true);
    setLast(({ run }) => ({ place: placeOfHour(0), pulls: true, run: run + 1 }));
  };

  return (
    <section aria-labelledby={titleId} className="st-playable" data-markdown="skip">
      <p className="st-playable-title" id={titleId}>
        {t({
          description: "The title of a lesson a visitor can try on the home page.",
          message: "Why the tide rises and falls",
        })}
      </p>
      <div className="st-playable-drawing" ref={ref}>
        {isNear && (
          <TidesBoard
            isPulling={isPulling}
            last={last}
            onMove={(place) => setLast(({ run }) => ({ place, pulls: false, run: run + 1 }))}
            isAgain={wasPulled}
            onSettled={() => {
              if (isPulling) {
                setIsPulling(false);
                setWasPulled(true);
              }
            }}
            words={words}
          />
        )}
      </div>
      <div className="st-playable-words">
        <div aria-live="polite">
          {word && <p className="st-playable-word">{word}</p>}
          <p>{line}</p>
          {ask && <p className="st-playable-ask">{ask}</p>}
        </div>
        <button
          aria-label={
            wasPulled
              ? t({
                  description: "A button that plays a lesson's drawing from its start once more.",
                  message: "See it again",
                })
              : undefined
          }
          className={wasPulled ? "st-button st-button-ghost st-playable-again" : "st-button"}
          disabled={isPulling && wasPulled}
          onClick={pull}
          type="button"
        >
          {wasPulled ? (
            <RotateCcwIcon aria-hidden="true" />
          ) : (
            <>
              <PlayIcon aria-hidden="true" />
              {t({
                description:
                  "A button in a lesson on tides: the visitor makes the Moon pull the sea. A verb.",
                message: "Pull the water",
              })}
            </>
          )}
        </button>
      </div>
    </section>
  );
}
