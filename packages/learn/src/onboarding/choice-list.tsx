"use client";

import { Checkbox } from "@zoonk/ui/components/checkbox";
import { ShortcutKbd } from "@zoonk/ui/components/kbd";
import { RadioGroup, RadioGroupItem, RadioGroupOption } from "@zoonk/ui/components/radio-group";
import { useNumberKeys } from "@zoonk/ui/hooks/use-keyboard";
import { MAX_PICK_KEYS, shortcutKeys } from "@zoonk/ui/lib/shortcuts";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { Fragment, useRef, useState } from "react";
import { CHOICE_MARK_LINE_CLASS } from "../_components/answer-pick-mark";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
} from "../_components/list-group";
import { CHOICE_GROUP_CLASS, CHOICE_PICKED_ROW_CLASS } from "./choice-styles";
import { useOnboardingAnnounce } from "./onboarding-announcer";
import { useQuestionTouch } from "./question-touch";

export type Choice<Value extends string> = {
  /** What the choice asks for, such as a field. Shown under the list, so picking moves no row. */
  after?: React.ReactNode;
  /**
   * What acts on this choice alone, such as a retry for a pick that failed: drawn under its words,
   * inside its highlight, so it reads as the choice's own. Not part of the choice's name.
   */
  attached?: React.ReactNode;
  description?: React.ReactNode;
  label: React.ReactNode;
  /** A short value at the row's end, such as what the choice comes to. */
  trailing?: React.ReactNode;
  value: Value;
};

/** A row with something attached under it: its fill runs on into the attached block's. */
const CHOICE_ROW_WITH_ATTACHED_CLASS = "before:-bottom-px before:rounded-b-none";

/** Starts where the row's words do, whether or not a number key's column comes first. */
const CHOICE_ATTACHED_CLASS = cn(
  CHOICE_PICKED_ROW_CLASS,
  "relative isolate flex pb-3",
  "before:-inset-s-bleed before:-inset-e-bleed before:pointer-events-none before:absolute before:top-0 before:bottom-0.5 before:-z-10 before:rounded-b-lg",
);

export const CHOICE_ROW_CLASS = cn(
  LIST_ROW_INTERACTIVE_CLASS,
  CHOICE_PICKED_ROW_CLASS,
  "group/choice has-focus-visible:before:ring-ring/50 cursor-pointer has-focus-visible:before:ring-[3px] has-focus-visible:before:ring-inset",
);

/**
 * A row's number key, only where there is a keyboard (a fine pointer). There, rows past the tenth
 * keep its room empty, so every label starts on one edge.
 */
function ChoiceKey({ index }: { index: number }) {
  return (
    <ListRowLeading className="hidden w-5 justify-center pointer-fine:flex pointer-fine:empty:flex">
      {index < MAX_PICK_KEYS && <ShortcutKbd index={index} shortcut="pick" />}
    </ListRowLeading>
  );
}

function ChoiceRowText({
  children,
  description,
  index,
  numberKeys,
}: {
  children: React.ReactNode;
  description?: React.ReactNode;
  index: number;
  numberKeys: boolean;
}) {
  return (
    <>
      {numberKeys && <ChoiceKey index={index} />}

      <ListRowContent>
        <ListRowTitle>{children}</ListRowTitle>
        {description && <ListRowDescription>{description}</ListRowDescription>}
      </ListRowContent>
    </>
  );
}

/**
 * `onPick` hears only a deliberate pick (a tap, a click or a number key), never the arrow keys, so
 * a one-answer question can move on with it.
 */
export function ChoiceList<Value extends string>({
  choices,
  label,
  numberKeys = true,
  onChange,
  onPick,
  pickOnEnter = false,
  readOnly = false,
  value,
}: {
  choices: Choice<Value>[];
  label: string;
  numberKeys?: boolean;
  /** Enter picks the highlighted choice, where no form's button answers it. */
  pickOnEnter?: boolean;
  onChange: (value: Value) => void;
  onPick?: (value: Value) => void;
  readOnly?: boolean;
  value: Value | null;
}) {
  const t = useExtracted();
  const announce = useOnboardingAnnounce();
  const touch = useQuestionTouch();

  // The option a pointer went down on, so its click counts as a pick and a keyboard's doesn't.
  const pointerPick = useRef<Value | null>(null);

  const pickDeliberately = (choice: Choice<Value>) => {
    if (!onPick || readOnly) {
      return;
    }

    onPick(choice.value);

    if (typeof choice.label === "string") {
      announce?.(t("You picked {answer}", { answer: choice.label }));
    }
  };

  useNumberKeys({
    count: choices.length,
    enabled: numberKeys && !readOnly,
    onPick: (index) => {
      const choice = choices[index];

      if (!choice) {
        return false;
      }

      touch();

      // Like a click on a picked radio, the key leaves the pick as it is.
      if (choice.value !== value) {
        onChange(choice.value);
      }

      pickDeliberately(choice);
    },
  });

  const pickByPointer = (choice: Choice<Value>) => {
    if (pointerPick.current === choice.value) {
      pointerPick.current = null;
      pickDeliberately(choice);
    }
  };

  const pick = (next: unknown) => {
    const choice = choices.find((item) => item.value === next);

    if (choice) {
      touch();
      onChange(choice.value);
    }
  };

  return (
    <>
      <RadioGroup
        aria-label={label}
        className={cn(CHOICE_GROUP_CLASS, "gap-0")}
        onKeyDown={(event) => {
          pointerPick.current = null;
          const highlighted = choices.find((choice) => choice.value === value);

          if (pickOnEnter && event.key === "Enter" && highlighted) {
            event.preventDefault();
            pickDeliberately(highlighted);
          }
        }}
        onValueChange={pick}
        readOnly={readOnly}
        value={value}
      >
        {choices.map((choice, index) => (
          <Fragment key={choice.value}>
            <RadioGroupOption
              className={cn(CHOICE_ROW_CLASS, choice.attached && CHOICE_ROW_WITH_ATTACHED_CLASS)}
              data-highlighted={choice.value === value || undefined}
              data-slot="choice-row"
              onClick={() => pickByPointer(choice)}
              onPointerDown={() => {
                pointerPick.current = choice.value;
              }}
            >
              <ChoiceRowText description={choice.description} index={index} numberKeys={numberKeys}>
                {choice.label}
              </ChoiceRowText>

              {choice.trailing}
              <RadioGroupItem
                aria-keyshortcuts={numberKeys ? shortcutKeys("pick", index) : undefined}
                className={cn("self-center", CHOICE_MARK_LINE_CLASS)}
                value={choice.value}
              />
            </RadioGroupOption>

            {choice.attached && (
              <div
                className={cn(CHOICE_ATTACHED_CLASS, numberKeys && "pointer-fine:ps-8")}
                data-highlighted={choice.value === value || undefined}
                data-slot="choice-attached"
              >
                {choice.attached}
              </div>
            )}
          </Fragment>
        ))}
      </RadioGroup>

      {choices.find((choice) => Boolean(choice.after))?.after}
    </>
  );
}

/**
 * A saved setting's choices: a tap, a number key or Enter on the highlighted one picks it, and the
 * arrow keys only move. An undo or another screen's change moves `value`, and the highlight follows.
 */
export function SettingChoiceList<Value extends string>({
  choices,
  label,
  numberKeys = true,
  onPick,
  pending,
  value,
}: {
  choices: Choice<Value>[];
  label: string;
  numberKeys?: boolean;
  onPick: (value: Value) => void;
  pending: boolean;
  value: Value | null;
}) {
  const [highlighted, setHighlighted] = useState(value);
  const [shownSaved, setShownSaved] = useState(value);

  if (shownSaved !== value) {
    setShownSaved(value);
    setHighlighted(value);
  }

  return (
    <ChoiceList
      choices={choices}
      label={label}
      numberKeys={numberKeys}
      onChange={setHighlighted}
      onPick={onPick}
      pickOnEnter
      readOnly={pending}
      value={highlighted}
    />
  );
}

/**
 * Number keys tick and untick its rows, as they pick a `ChoiceList`'s: the screen's one list
 * answers 1 to 9 whether it takes one answer or several. Turn them off beside another list.
 */
export function CheckList<Value extends string>({
  choices,
  label,
  max,
  numberKeys = true,
  onChange,
  readOnly = false,
  toggle,
  value,
}: {
  choices: Choice<Value>[];
  label: string;
  max?: number;
  numberKeys?: boolean;
  onChange: (value: Value[]) => void;
  readOnly?: boolean;
  /** The list a tap on `choice` leaves, or null while it can't be picked; without it, a tap ticks or unticks it within `max`. */
  toggle?: (value: readonly Value[], choice: Value) => Value[] | null;
  value: readonly Value[];
}) {
  const touch = useQuestionTouch();
  const isFull = max !== undefined && value.length >= max;

  const next = (choice: Choice<Value>): Value[] | null => {
    if (toggle) {
      return toggle(value, choice.value);
    }

    if (value.includes(choice.value)) {
      return value.filter((item) => item !== choice.value);
    }

    return isFull ? null : [...value, choice.value];
  };

  const isOff = (choice: Choice<Value>) => readOnly || next(choice) === null;

  const pick = (choice: Choice<Value>) => {
    const changed = next(choice);

    if (changed) {
      onChange(changed);
    }
  };

  useNumberKeys({
    count: choices.length,
    enabled: numberKeys && !readOnly,
    onPick: (index) => {
      const choice = choices[index];

      if (!choice || isOff(choice)) {
        return false;
      }

      touch();
      pick(choice);
    },
  });

  return (
    <div aria-label={label} className={CHOICE_GROUP_CLASS} data-slot="choice-list" role="group">
      {choices.map((choice, index) => {
        const isPicked = value.includes(choice.value);
        const isDisabled = isOff(choice);

        return (
          <label
            className={cn(CHOICE_ROW_CLASS, isDisabled && "cursor-not-allowed opacity-50")}
            data-highlighted={isPicked || undefined}
            data-slot="choice-row"
            key={choice.value}
          >
            <ChoiceRowText description={choice.description} index={index} numberKeys={numberKeys}>
              {choice.label}
            </ChoiceRowText>
            <Checkbox
              aria-keyshortcuts={numberKeys ? shortcutKeys("pick", index) : undefined}
              checked={isPicked}
              className={cn("self-center", CHOICE_MARK_LINE_CLASS)}
              disabled={isDisabled}
              onCheckedChange={() => pick(choice)}
            />
          </label>
        );
      })}
    </div>
  );
}
