"use client";

import {
  type InstrumentHole,
  type PlayDrawing,
} from "@zoonk/core/library/instruments/play-position-contract";
import { type PlayScoreStep } from "@zoonk/core/library/instruments/play-score-contract";
import { useExtracted, useFormatter } from "next-intl";
import { useNoteNames } from "../../_utils/use-music-labels";

type SoundedStep = Exclude<PlayScoreStep, { kind: "rest" }>;
type Press = { finger: number | null; fret: number };

function useStringWords() {
  const t = useExtracted();

  /** Players number the strings from the thinnest. */
  return ({ hasFrets, press, string }: { hasFrets: boolean; press: Press; string: number }) => {
    if (press.fret === 0) {
      return t("String {string}, open", { string: String(string) });
    }

    const finger = String(press.finger ?? "");

    return hasFrets
      ? t("String {string}, fret {fret}, finger {finger}", {
          finger,
          fret: String(press.fret),
          string: String(string),
        })
      : t("String {string}, finger {finger}", { finger, string: String(string) });
  };
}

function useHoleWords() {
  const t = useExtracted();

  return ({ finger, hand, shape }: InstrumentHole): string => {
    if (shape === "half") {
      return t("Left index finger over half the hole");
    }

    const fingers: Record<InstrumentHole["finger"], string> = {
      index: hand === "left" ? t("Left index finger") : t("Right index finger"),
      little: hand === "left" ? t("Left little finger") : t("Right little finger"),
      middle: hand === "left" ? t("Left middle finger") : t("Right middle finger"),
      ring: hand === "left" ? t("Left ring finger") : t("Right ring finger"),
      thumb: hand === "left" ? t("Left thumb") : t("Right thumb"),
    };

    return fingers[finger];
  };
}

/** Where the hands go, in words: what a learner who can't see the drawing hears. */
export function usePositionWords(drawing: PlayDrawing): (step: SoundedStep) => string {
  const t = useExtracted();
  const format = useFormatter();
  const { spoken } = useNoteNames();
  const stringWords = useStringWords();
  const holeWords = useHoleWords();
  const strings = "strings" in drawing ? drawing.strings.length : 0;

  return ({ position, written }) => {
    switch (position.kind) {
      case "frets":
        return position.strings
          .flatMap((press, index) =>
            press ? [stringWords({ hasFrets: true, press, string: strings - index })] : [],
          )
          .join(". ");
      case "string":
        return stringWords({ hasFrets: false, press: position, string: strings - position.string });
      case "keys":
        return position.keys
          .map(({ finger, hand }, index) => {
            if (finger === null) {
              return hand === "left" ? t("Left hand") : t("Right hand");
            }

            const words = { finger: String(finger), note: spoken([written].flat()[index] ?? "") };

            return hand === "left"
              ? t("{note}, left hand, finger {finger}", words)
              : t("{note}, right hand, finger {finger}", words);
          })
          .join(". ");
      case "valves":
        return position.pressed.length === 0
          ? t("No valves")
          : t("{count, plural, one {Valve {valves}} other {Valves {valves}}}", {
              count: position.pressed.length,
              valves: format.list(position.pressed.map(String)),
            });
      case "slide":
        return t("Slide position {position}", { position: String(position.position) });
      case "holes": {
        const closed =
          drawing.kind === "holes"
            ? drawing.holes.filter((hole) => position.closed.includes(hole.id))
            : [];

        return closed.length === 0
          ? t("No fingers")
          : format.list(closed.map((hole) => holeWords(hole)));
      }
      case "height":
        return "";
      default:
        return position satisfies never;
    }
  };
}
