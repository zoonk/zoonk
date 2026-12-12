"use client";

import { MAX_GOAL_PROMPT_LENGTH } from "@zoonk/core/goals/goal-input-limits";
import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { takeKeptPastes } from "@zoonk/ui/hooks/use-kept-typing";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useEffectEvent, useId, useLayoutEffect, useState } from "react";
import {
  GoalField,
  GoalFieldExample,
  GoalFieldLabel,
  GoalFieldText,
  type useGoalFieldAction,
} from "./goal-field";
import { withoutPasted } from "./pasted-material";
import { useLocalGoalExample } from "./use-local-goal-example";

type GoalAction = ReturnType<typeof useGoalFieldAction>;

/** What a paste brings: files (a copied photo) or text, and the box's own words it lands in. */
export type GoalPaste = { files: File[]; selectionLength: number; text: string; words: string };

/** True when the material took it, so it never lands in the words. */
export type GoalPasteHandler = (paste: GoalPaste) => boolean;

function hasFiles(transfer: DataTransfer | null): boolean {
  return Boolean(transfer?.types.includes("Files"));
}

function toPaste(field: HTMLTextAreaElement, transfer: DataTransfer): GoalPaste {
  return {
    files: [...transfer.files],
    selectionLength: field.selectionEnd - field.selectionStart,
    text: transfer.getData("text/plain"),
    words: field.value,
  };
}

/**
 * Each text pasted into `field` before the page's code arrived goes to `onPaste` as a paste would,
 * with the words typed around it. One edited since is plain words, unless the words are still past
 * the goal's limit, which only that paste could have taken them. Returns the words left once it
 * took any, or null.
 */
export function takeEarlyPastes({
  field,
  onPaste,
}: {
  field: HTMLTextAreaElement;
  onPaste: GoalPasteHandler;
}): string | null {
  let words: string | null = null;

  for (const text of takeKeptPastes(field)) {
    const rest = withoutPasted({ pasted: text, words: words ?? field.value });

    if (rest !== null && onPaste({ files: [], selectionLength: 0, text, words: rest })) {
      words = rest;
    }
  }

  if (words === null && field.value.trim().length > MAX_GOAL_PROMPT_LENGTH) {
    return onPaste({ files: [], selectionLength: 0, text: field.value, words: "" }) ? "" : null;
  }

  return words;
}

/**
 * The limit stays out of the server's HTML: a browser cuts a paste at `maxLength` before the page's
 * code arrives. What was pasted then goes to `onPaste` as a paste would, and the words typed stay:
 * at once in a box that keeps material, and when the words are sent in a box without room for it
 * (the Plan's, the buddy's), which carries it to Start.
 */
function useEarlyPaste({
  goal,
  keepsMaterial,
  onPaste,
}: {
  goal: Pick<GoalAction, "field" | "replace">;
  keepsMaterial: boolean;
  onPaste?: GoalPasteHandler;
}) {
  const mounted = useIsMounted();

  const takeEarlyPaste = () => {
    const field = goal.field.ref.current;
    return field && onPaste ? takeEarlyPastes({ field, onPaste }) : null;
  };

  // Before a tap made while the page loaded is replayed, so that send finds the material.
  const keepEarlyPaste = useEffectEvent(() => {
    const words = keepsMaterial ? takeEarlyPaste() : null;

    if (words !== null) {
      goal.replace(words);
    }
  });

  useLayoutEffect(() => {
    keepEarlyPaste();
  }, []);

  /** On send: true when an early paste went on, so the words aren't sent as a goal. */
  const sendEarlyPaste = () => {
    if (takeEarlyPaste() === null) {
      return false;
    }

    goal.replace("");
    return true;
  };

  return { maxLength: mounted ? MAX_GOAL_PROMPT_LENGTH : undefined, sendEarlyPaste };
}

/** A page that draws the box in its own look names its parts' classes. */
export type ComposerBoxClassNames = {
  controls?: string;
  form?: string;
  label?: string;
  say?: string;
  words?: string;
};

type ComposerBoxProps = {
  /** Takes focus as it shows, with a fine pointer only. */
  autoFocusOnPointer?: boolean;
  children?: React.ReactNode;
  classNames?: ComposerBoxClassNames;
  defaultValue?: string;
  example: React.ReactNode;
  goal: Pick<GoalAction, "action" | "field" | "replace">;
  /** The form's id, for a submit button drawn outside the box. */
  id?: string;
  /** The words before what's typed, such as "I want to". */
  label: React.ReactNode;
  material?: React.ReactNode;
  onDropFiles?: (files: File[]) => void;
  onPaste?: GoalPasteHandler;
  /** Undo right after a paste became material; true when it took the undo. */
  onUndo?: () => boolean;
  /** While what was sent waits on its material: the words it went with can't change under it. */
  readOnly?: boolean;
};

/**
 * The box words and material are sent in: its label, then an example until something is typed, the
 * learner's material under the words, then the box's own controls (`children`), which take the line
 * under them when the box is narrow. A long paste, a lone link and a file go to `onPaste` and
 * `onDropFiles`, so nothing is cut at the limit. The goal box and the free tools' boxes draw it.
 */
export function ComposerBox({
  autoFocusOnPointer = false,
  children,
  classNames,
  defaultValue,
  example,
  goal,
  id,
  label,
  material,
  onDropFiles,
  onPaste,
  onUndo,
  readOnly = false,
}: ComposerBoxProps) {
  const inputId = useId();
  const exampleId = useId();
  const [dragging, setDragging] = useState(false);

  const { maxLength, sendEarlyPaste } = useEarlyPaste({
    goal,
    keepsMaterial: material !== undefined,
    onPaste,
  });

  return (
    <GoalField
      // A press made while the page loaded is replayed into the action, not `onSubmit`.
      action={(data) => {
        if (readOnly || !sendEarlyPaste()) {
          goal.action(data);
        }
      }}
      aria-busy={readOnly || undefined}
      className={cn(
        "data-dragging:inset-ring-ring data-dragging:ring-ring/50 @container grid grid-cols-[minmax(0,1fr)_auto] data-dragging:ring-[3px]",
        classNames?.form,
      )}
      data-dragging={dragging || undefined}
      id={id}
      // Words that arrived before the limit did can be past it; sending them carries them to Start.
      noValidate
      onDragLeave={(event) => {
        const into = event.relatedTarget;

        if (!(into instanceof Node && event.currentTarget.contains(into))) {
          setDragging(false);
        }
      }}
      onDragOver={(event) => {
        if (onDropFiles && hasFiles(event.dataTransfer)) {
          event.preventDefault();
          setDragging(true);
        }
      }}
      onDrop={(event) => {
        setDragging(false);

        if (onDropFiles && hasFiles(event.dataTransfer)) {
          event.preventDefault();
          onDropFiles([...event.dataTransfer.files]);
        }
      }}
    >
      <div
        className={cn(
          "col-span-2 row-start-1 flex min-w-0 flex-wrap items-start gap-x-2 @xl:col-span-1",
          classNames?.say,
        )}
      >
        <GoalFieldLabel className={classNames?.label} htmlFor={inputId}>
          {label}
        </GoalFieldLabel>

        <div className={cn("group/goal grid min-w-0 grow basis-3/5", classNames?.words)}>
          <GoalFieldExample id={exampleId}>{example}</GoalFieldExample>
          <GoalFieldText
            aria-describedby={exampleId}
            autoFocusOnPointer={autoFocusOnPointer}
            className="col-start-1 row-start-1 contain-inline-size"
            defaultValue={defaultValue}
            id={inputId}
            maxLength={maxLength}
            onKeyDown={(event) => {
              const undo =
                (event.metaKey || event.ctrlKey) &&
                !event.shiftKey &&
                event.key.toLowerCase() === "z";

              if (undo && !readOnly && onUndo?.()) {
                event.preventDefault();
              }
            }}
            onPaste={(event) => {
              if (!readOnly && onPaste?.(toPaste(event.currentTarget, event.clipboardData))) {
                event.preventDefault();
              }
            }}
            placeholder=" "
            readOnly={readOnly}
            {...goal.field}
          />
        </div>
      </div>

      <div className="col-span-2 row-start-2 min-w-0 empty:hidden" data-slot="goal-material">
        {material}
      </div>

      <div
        className={cn(
          "col-span-2 row-start-3 flex flex-wrap items-center justify-end gap-1 empty:hidden @xl:col-span-1 @xl:col-start-2 @xl:row-start-1",
          classNames?.controls,
        )}
      >
        {children}
      </div>
    </GoalField>
  );
}

/**
 * The box a goal is typed in on every app page that starts one (Today, the Plan, the buddy): "I want
 * to" and an example from the learner's own country.
 */
export function GoalBox(props: Omit<ComposerBoxProps, "autoFocusOnPointer" | "example" | "label">) {
  const t = useExtracted();
  const example = useLocalGoalExample();

  const exampleText = t({
    description:
      "Each branch names its own exam as people there call it (共通テスト, 수능): keep that exam in it, never another country's.",
    message:
      "{exam, select, abitur {pass the Abitur, speak {language}…} bac {pass the bac, speak {language}…} enem {pass the ENEM, speak {language}…} exani {pass the EXANI-II, speak {language}…} kyotsu {do well on the Common Test, speak {language}…} matura {pass the matura, speak {language}…} maturita {pass the maturità, speak {language}…} suneung {do well on the CSAT, speak {language}…} yks {do well on the YKS, speak {language}…} other {pass the SAT, speak {language}…}}",
    values: example,
  });

  return <ComposerBox autoFocusOnPointer example={exampleText} label={t("I want to")} {...props} />;
}
