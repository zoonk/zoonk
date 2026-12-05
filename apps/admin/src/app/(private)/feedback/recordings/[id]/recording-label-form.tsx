"use client";

import { type AdminActionState, useAdminActionState } from "@/lib/use-admin-action-state";
import {
  SPOKEN_TAKE_LABELS,
  type SpokenTakeLabel,
} from "@zoonk/core/spoken-takes/spoken-take-contract";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { EnterButton } from "@zoonk/ui/components/enter-button";
import { RadioInput } from "@zoonk/ui/components/radio-input";
import { cn } from "@zoonk/ui/lib/utils";
import { createContext, use, useState } from "react";
import { RECORDING_LABELS, wordKey } from "../_utils/recording-labels";
import { saveRecordingLabelAction } from "./_actions/save-recording-label";

const INITIAL_STATE: AdminActionState = { error: null, submissionId: 0 };

const LABEL_NOTES: Record<SpokenTakeLabel, string> = {
  notUnderstandable: "A word or more would be lost",
  understandable: "Every word comes through",
  unusable: "Silence, noise, cut off or another sentence",
};

type LabelDraft = {
  flagged: ReadonlySet<string>;
  label: SpokenTakeLabel | null;
  unscored: ReadonlySet<string>;
};

type LabelFormContext = {
  draft: LabelDraft;
  isSaving: boolean;
  setDraft: (change: (draft: LabelDraft) => LabelDraft) => void;
};

const LabelForm = createContext<LabelFormContext | null>(null);

function useLabelForm(): LabelFormContext {
  const context = use(LabelForm);

  if (!context) {
    throw new Error("RecordingLabelFields and RecordingLabelBar sit inside RecordingLabelForm.");
  }

  return context;
}

function isReady({ flagged, label }: LabelDraft): boolean {
  return label === "notUnderstandable" ? flagged.size > 0 : label !== null;
}

/**
 * The page's one form: the fields above and the save in the bottom bar share its state, so the save
 * waits until the label is whole. A word is either one a listener wouldn't understand or one left
 * out of the score, never both.
 */
export function RecordingLabelForm({
  children,
  initial,
  takeId,
}: {
  children: React.ReactNode;
  initial: { flaggedWords: string[]; label: SpokenTakeLabel | null; unscoredWords: string[] };
  takeId: string;
}) {
  const [draft, setDraft] = useState<LabelDraft>(() => ({
    flagged: new Set(initial.flaggedWords.map((word) => wordKey(word))),
    label: initial.label,
    unscored: new Set(initial.unscoredWords.map((word) => wordKey(word))),
  }));

  const [, formAction, isSaving] = useAdminActionState({
    action: saveRecordingLabelAction,
    initialState: INITIAL_STATE,
  });

  return (
    <LabelForm value={{ draft, isSaving, setDraft }}>
      <form action={formAction} className="contents">
        <input name="takeId" type="hidden" value={takeId} />
        {children}
      </form>
    </LabelForm>
  );
}

const CHIP_CLASS = cn(
  "border-input hover:bg-muted has-focus-visible:ring-ring/50 relative flex cursor-pointer items-center rounded-lg border transition-colors has-focus-visible:ring-[3px]",
  "has-checked:bg-foreground has-checked:hover:bg-foreground has-checked:text-background has-checked:border-transparent",
);

const HIDDEN_INPUT_CLASS =
  "absolute inset-0 m-0 cursor-pointer appearance-none rounded-lg opacity-0";

function LabelChoice() {
  const { draft, setDraft } = useLabelForm();

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-3 text-base font-medium">Would a native listener understand it?</legend>

      <div className="grid gap-2 sm:grid-cols-3">
        {SPOKEN_TAKE_LABELS.map((label) => (
          <label className={cn(CHIP_CLASS, "flex-col items-start gap-0.5 px-3.5 py-3")} key={label}>
            <RadioInput
              checked={draft.label === label}
              className={HIDDEN_INPUT_CLASS}
              name="label"
              onChange={() => setDraft((current) => ({ ...current, label }))}
              value={label}
            />
            <span className="text-sm font-medium">{RECORDING_LABELS[label]}</span>
            <span className="text-xs opacity-75">{LABEL_NOTES[label]}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function WordPicker({
  legend,
  name,
  note,
  words,
}: {
  legend: string;
  name: "flaggedWords" | "unscoredWords";
  note?: string;
  words: string[];
}) {
  const { draft, setDraft } = useLabelForm();
  const picked = name === "flaggedWords" ? draft.flagged : draft.unscored;

  function toggle(word: string) {
    const key = wordKey(word);

    setDraft((current) => {
      const own = new Set(name === "flaggedWords" ? current.flagged : current.unscored);
      const other = new Set(name === "flaggedWords" ? current.unscored : current.flagged);

      if (own.has(key)) {
        own.delete(key);
      } else {
        own.add(key);
        other.delete(key);
      }

      return name === "flaggedWords"
        ? { ...current, flagged: own, unscored: other }
        : { ...current, flagged: other, unscored: own };
    });
  }

  // A word said twice is one choice: the label names words, not places in the sentence.
  const choices = [...new Map(words.map((word) => [wordKey(word), word])).values()];

  return (
    <fieldset className="flex flex-col">
      <legend className="text-base font-medium">{legend}</legend>
      {note ? <p className="text-muted-foreground mt-0.5 text-sm">{note}</p> : null}

      <div className="mt-3 flex flex-wrap gap-2">
        {choices.map((word) => (
          <label className={cn(CHIP_CLASS, "min-h-11 px-3 text-base sm:min-h-9")} key={word}>
            <input
              checked={picked.has(wordKey(word))}
              className={HIDDEN_INPUT_CLASS}
              name={name}
              onChange={() => toggle(word)}
              type="checkbox"
              value={word}
            />
            {word}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function RecordingLabelFields({ words }: { words: string[] }) {
  const { draft } = useLabelForm();

  return (
    <div className="max-w-column flex flex-col gap-8">
      <LabelChoice />

      {draft.label === "notUnderstandable" ? (
        <WordPicker
          legend="Which words wouldn't they understand?"
          name="flaggedWords"
          words={words}
        />
      ) : null}

      {draft.label === "understandable" || draft.label === "notUnderstandable" ? (
        <WordPicker
          legend="Small words to leave out of the score"
          name="unscoredWords"
          note="A slip a listener still follows in context, such as “the” said quickly."
          words={words}
        />
      ) : null}
    </div>
  );
}

export function RecordingLabelBar() {
  const { draft, isSaving } = useLabelForm();

  return (
    <BottomBar>
      <BottomBarActions>
        <EnterButton busy={isSaving} disabled={!isReady(draft)} size="xl" type="submit">
          Save label
        </EnterButton>
      </BottomBarActions>
    </BottomBar>
  );
}
