"use client";

import { type LanguageAim } from "@zoonk/core/language/aims/language-aims";
import { safeAsync } from "@zoonk/utils/error";
import { useRef, useState } from "react";
import { type FinishForecast } from "../_components/finish-readout";

type ChoiceEnds<Choice extends string> = {
  ends: Partial<Record<Choice, FinishForecast | null>>;
  request: number;
};

/**
 * When the plan would end with each choice, read from the planner as picking it would lay the plan
 * out (`read`, null while it isn't known). Asked only while the choices show, since each one plans
 * the goal again; an answer to an earlier ask is dropped.
 */
export function useChoiceEnds<Choice extends string>(
  read: (choice: Choice) => Promise<FinishForecast | null>,
) {
  const [state, setState] = useState<ChoiceEnds<Choice>>({ ends: {}, request: 0 });
  const last = useRef(0);

  const ask = (choices: readonly Choice[]) => {
    last.current += 1;
    const request = last.current;
    setState({ ends: {}, request });

    for (const choice of choices) {
      void safeAsync(() => read(choice)).then(({ data }) => {
        setState((current) =>
          current.request === request
            ? { ...current, ends: { ...current.ends, [choice]: data ?? null } }
            : current,
        );
      });
    }
  };

  return { ask, ends: state.ends };
}

/** When each aim would be reached. */
export function useAimEnds(read: (aim: LanguageAim) => Promise<FinishForecast | null>) {
  return useChoiceEnds(read);
}
