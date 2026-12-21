"use client";

import { PlayerPreview } from "@zoonk/player/preview/player-preview";
import {
  type PreviewState,
  getPreviewEntry,
  previewLesson,
} from "@zoonk/player/preview/preview-catalog";
import { buildLesson } from "@zoonk/player/preview/preview-lesson";
import { useMemo } from "react";
import { balanceStep, earthStep, musicStep } from "../../../../store/store-activities";
import { type Scene, selected } from "../../../../store/store-question";

function story(props: Scene) {
  const { scene, id, examples, locale } = props;

  const interactive =
    scene === "earth" ||
    (scene === "work" && !examples.markets.find((entry) => entry.id === id)?.practice);

  const choice: PreviewState = interactive ? "answering" : "checked";
  const state: PreviewState = scene === "retry" ? "missed" : choice;

  if (scene === "tool" || scene === "move") {
    const entry = getPreviewEntry(`activity-${id}`);

    if (!entry) {
      return null;
    }

    if (scene === "move") {
      return { lesson: previewLesson(entry, "answering"), state: "answering" as const };
    }

    return { lesson: previewLesson(entry, state), state };
  }

  if (scene === "balance") {
    return {
      lesson: buildLesson([balanceStep(locale)], {
        id: "balance",
        language: locale,
        title: examples.algebra.title,
      }),
      state: "answering" as const,
    };
  }

  if (scene === "earth") {
    return {
      lesson: buildLesson([earthStep(examples)], {
        id: "earth",
        language: locale,
        title: examples.earth.title,
      }),
      state,
    };
  }

  if (scene === "lesson") {
    return {
      lesson: buildLesson([musicStep(examples)], {
        id: "major",
        language: locale,
        title: examples.music.title,
      }),
      state,
    };
  }

  const { step, title } = selected(props);
  return { lesson: buildLesson([step], { id: "practice", language: locale, title }), state };
}
export function StoreLesson(props: Scene) {
  const sample = useMemo(() => story(props), [props]);
  return sample ? <PlayerPreview {...sample} /> : null;
}
