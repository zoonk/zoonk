"use client";

import { shownAt } from "@zoonk/core/library/simulations/situation-drawing";
import { runSituation } from "@zoonk/core/library/simulations/situation-run";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { useState } from "react";
import {
  PlayerChoiceScene,
  PlayerChoiceScenePrompt,
} from "../../../components/player-choice-scene";
import { LessonQuestion } from "../../_components/lesson-step-text";
import { RuleNotNow, RuleReadout } from "../../_components/rule-parts";
import { useLessonPlayer } from "../../lesson-player-context";
import { type LessonStepViewProps } from "../lesson-step-view-props";
import { type SimulationStep } from "./simulation-progress";
import { SituationDrawing } from "./situation-drawing";
import { type RuleDraft, canKeep, ruleDraftFor, useSituationHost } from "./situation-host";
import { SituationStepper } from "./situation-stepper";
import { useSituationWords } from "./use-situation-words";

function Chip({
  label,
  onChange,
  options,
  value,
}: {
  label: string;
  onChange: (id: string) => void;
  options: readonly { id: string; label: string }[];
  value: string;
}) {
  if (options.length === 1) {
    return (
      <span className="border-border justify-self-start rounded-2xl border px-5 py-3 text-lg font-semibold">
        {options[0]?.label}
      </span>
    );
  }

  return (
    <NativeSelect
      aria-label={label}
      onChange={(event) => onChange(event.target.value)}
      value={value}
    >
      {options.map((option) => (
        <NativeSelectOption key={option.id} value={option.id}>
          {option.label}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}

/**
 * Never graded; "Not now" leaves the rule unsaved, and shows only where a rule would save. A
 * drawing shows the practice case as the rule leaves it, with the rule's result right under it so
 * both read together before the controls.
 */
export function SimulationRuleView({ isLocked, step }: LessonStepViewProps<SimulationStep>) {
  const { actions } = useLessonPlayer();
  const host = useSituationHost();
  const { screen, situation } = step.content;
  const words = useSituationWords(situation);

  const slot = situation.ruleSlots.find(
    (item) => screen.kind === "rule" && item.id === screen.slot,
  );

  const [draft, setDraft] = useState<RuleDraft>(() => ruleDraftFor(host, step, slot));

  if (!slot) {
    return null;
  }

  const action = slot.actions.find((item) => item.id === draft.action) ?? slot.actions[0];

  function update(next: Partial<RuleDraft>) {
    const merged = { ...draft, ...next, skip: false };
    host.setRuleDraft(step.id, merged);
    setDraft(merged);
  }

  function skip() {
    host.setRuleDraft(step.id, { ...draft, skip: true });
    actions.continue();
  }

  const rule = { action: draft.action, slot: slot.id, trigger: draft.trigger, value: draft.value };

  const practice = runSituation(situation, slot.practice.choices, {
    facts: slot.practice.facts,
    rule,
  });

  const readout =
    practice.status === "ended" ? words.reading(slot.readout.reading, practice.state) : null;

  return (
    <PlayerChoiceScene>
      <PlayerChoiceScenePrompt>
        <LessonQuestion>{slot.prompt}</LessonQuestion>
        <SituationDrawing
          facts={slot.practice.facts}
          shown={practice.status === "invalid" ? null : shownAt(practice)}
          situation={situation}
        />
        {readout && <RuleReadout>{slot.readout.text.replace("{value}", readout.text)}</RuleReadout>}
      </PlayerChoiceScenePrompt>

      <div className="grid w-full grid-cols-1 gap-y-2 text-lg sm:grid-cols-[auto_1fr] sm:items-center sm:gap-x-6 sm:gap-y-4">
        <span className="text-muted-foreground">{slot.words.beforeTrigger}</span>
        <Chip
          label={slot.words.beforeTrigger}
          onChange={(trigger) => update({ trigger })}
          options={slot.triggers}
          value={draft.trigger}
        />

        <span className="text-muted-foreground mt-3 sm:mt-0">{slot.words.beforeAction}</span>
        <Chip
          label={slot.words.beforeAction}
          onChange={(id) => {
            const next = slot.actions.find((item) => item.id === id);
            update({ action: id, value: next?.input.start ?? draft.value });
          }}
          options={slot.actions}
          value={draft.action}
        />

        {action && (
          <>
            <span className="hidden sm:block" />
            <div className="flex flex-wrap items-center gap-3">
              <SituationStepper
                disabled={isLocked}
                input={action.input}
                onChange={(value) => update({ value })}
                text={words.value(action.input.unit, draft.value)}
                value={draft.value}
              />
              {slot.words.afterAmount && (
                <span className="text-muted-foreground">{slot.words.afterAmount}</span>
              )}
            </div>
          </>
        )}
      </div>

      {canKeep(host, situation) && <RuleNotNow onClick={skip} />}
    </PlayerChoiceScene>
  );
}
