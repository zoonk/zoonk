"use client";

import { MAX_GOAL_SOURCES } from "@zoonk/core/goals/goal-input-limits";
import { isJsonObject } from "@zoonk/utils/json";
import { useEffect, useEffectEvent } from "react";
import { tabStorage } from "../_utils/device-storage";
import { type useGoalFieldAction } from "../onboarding/entry/goal-field";
import { type StartAttachment } from "../onboarding/entry/material-goal";
import { isSavedItem, toSavedItems } from "../onboarding/entry/saved-items";

function getKey(): string {
  return `zoonk:tool-box:${globalThis.location.pathname}`;
}

/**
 * Signing up leaves the page, so what its box holds stays in this tab and is back in the box, once,
 * when the page opens again.
 */
export function useKeptBox({
  attached,
  field,
  setAttached,
}: {
  attached: StartAttachment[];
  field: ReturnType<typeof useGoalFieldAction>;
  setAttached: React.Dispatch<React.SetStateAction<StartAttachment[]>>;
}) {
  const keep = useEffectEvent(() => {
    const items = toSavedItems(attached);
    const words = field.field.ref.current?.value ?? "";

    if (words || items.length > 0) {
      tabStorage.set(getKey(), JSON.stringify({ items, words }));
    }
  });

  const take = useEffectEvent(() => {
    const kept = tabStorage.getJson(getKey());
    tabStorage.remove(getKey());

    if (!isJsonObject(kept) || !Array.isArray(kept.items) || typeof kept.words !== "string") {
      return;
    }

    const items = kept.items.filter((item) => isSavedItem(item));

    setAttached((current) =>
      [...current, ...items.filter((item) => !current.some(({ id }) => id === item.id))].slice(
        0,
        MAX_GOAL_SOURCES,
      ),
    );

    if (kept.words && !field.field.ref.current?.value) {
      field.replace(kept.words);
    }
  });

  useEffect(() => {
    // The browser's Back can bring the page back as it was, its box still full.
    const forget = (event: PageTransitionEvent) => {
      if (event.persisted) {
        tabStorage.remove(getKey());
      }
    };

    const leave = () => keep();

    take();
    globalThis.addEventListener("pagehide", leave);
    globalThis.addEventListener("pageshow", forget);

    return () => {
      globalThis.removeEventListener("pagehide", leave);
      globalThis.removeEventListener("pageshow", forget);
    };
  }, []);
}
