"use client";

import { placeAtTurn } from "@zoonk/player/preview/place-at-turn";
import { PlayerPreview } from "@zoonk/player/preview/player-preview";
import {
  type PreviewState,
  getPreviewEntry,
  previewLesson,
} from "@zoonk/player/preview/preview-catalog";
import { buildLesson } from "@zoonk/player/preview/preview-lesson";
import { useMemo } from "react";
import { balanceStep, earthStep, musicStep, sqlStep } from "../../../../store/store-activities";
import { type Scene, selected } from "../../../../store/store-question";

/** The practices the store shows, each on the turn that shows it best. */
function practice({ examples, id, locale, scene }: Scene) {
  switch (scene) {
    case "balance":
      return {
        step: balanceStep(locale),
        title: examples.algebra.title,
        turn: { id: "step:0", presses: ["right"] },
      };
    case "earth":
      return {
        step: earthStep(examples, locale),
        title: examples.earth.title,
        turn: { id: "part:3" },
      };
    case "lesson":
      return {
        step: musicStep(examples, locale),
        title: examples.music.title,
        turn: { id: "to:3", presses: ["3"] },
      };
    case "work":
      return examples.markets.find((entry) => entry.id === id)?.practice
        ? null
        : {
            step: sqlStep(examples, locale),
            title: "SQL",
            turn: { id: "step:0", presses: ["right:0"] },
          };
    default:
      return null;
  }
}

function story(props: Scene) {
  const { scene, id, locale } = props;
  const state: PreviewState = scene === "retry" ? "missed" : "checked";

  if (scene === "tool" || scene === "move") {
    const entry = getPreviewEntry(`activity-${id}`);
    const shown: PreviewState = scene === "move" ? "answering" : state;
    return entry ? { lesson: previewLesson(entry, shown), state: shown } : null;
  }

  const played = practice(props);

  if (played) {
    const { step, title, turn } = played;

    return {
      lesson: buildLesson([step], { id: scene, language: locale, title }),
      place: placeAtTurn(step, turn),
      state: "answering" as const,
    };
  }

  const { step, title } = selected(props);
  return { lesson: buildLesson([step], { id: "practice", language: locale, title }), state };
}

export function StoreLesson(props: Scene) {
  const sample = useMemo(() => story(props), [props]);
  return sample ? <PlayerPreview {...sample} /> : null;
}
