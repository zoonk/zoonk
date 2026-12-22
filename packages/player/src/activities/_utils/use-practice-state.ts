"use client";

import { parseJsonOrNull } from "@zoonk/utils/json";
import { createContext, use, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { type z } from "zod";

export const PracticeWorkContext = createContext<{
  work?: Record<string, string>;
  edit: (key: string, value: string) => void;
} | null>(null);

function isInitializer<T>(value: T | (() => T)): value is () => T {
  return typeof value === "function";
}

/** A canvas can have work before it has an answer. Only edits, never mounting a screen, save a place. */
export function usePracticeState<T>(key: string, schema: z.ZodType<T>, initial: T | (() => T)) {
  const draft = use(PracticeWorkContext);

  const [value, setValue] = useState<T>(() => {
    const stored = draft?.work?.[key];

    if (stored !== undefined) {
      const field = schema.safeParse(parseJsonOrNull(stored));

      if (field.success) {
        return field.data;
      }
    }

    return isInitializer(initial) ? initial() : initial;
  });

  const previous = useRef(value);
  const report = useEffectEvent((next: T) => draft?.edit(key, JSON.stringify(next)));

  useLayoutEffect(() => {
    if (previous.current !== value) {
      previous.current = value;
      report(value);
    }
  }, [value]);

  return [value, setValue] as const;
}
