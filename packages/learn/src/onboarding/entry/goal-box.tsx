"use client";

import { MAX_GOAL_PROMPT_LENGTH } from "@zoonk/core/goals/goal-input-limits";
import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { useExtracted } from "next-intl";
import { useEffectEvent, useId, useLayoutEffect, useRef, useState } from "react";
import { toEarlyPaste } from "./carried-material";
import {
  GoalField,
  GoalFieldExample,
  GoalFieldLabel,
  GoalFieldText,
  type useGoalFieldAction,
} from "./goal-field";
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
 * The limit stays out of the server's HTML: a browser cuts a paste at `maxLength` before the page's
 * code arrives. What landed in the box before then, besides its own words, goes to `onPaste` whole,
 * as a paste would: at once in a box that keeps material, and when the words are sent in a box
 * without room for it (the Plan's, the buddy's), which carries it to Start.
 */
function useEarlyPaste({
  defaultValue = "",
  goal,
  keepsMaterial,
  onPaste,
}: {
  defaultValue?: string;
  goal: Pick<GoalAction, "field" | "replace">;
  keepsMaterial: boolean;
  onPaste?: GoalPasteHandler;
}) {
  const mounted = useIsMounted();
  const early = useRef<string | null>(null);

  // Before a tap made while the page loaded is replayed, so that send finds what was pasted.
  const takeEarlyPaste = useEffectEvent(() => {
    const words = goal.field.ref.current?.value ?? "";

    if (!onPaste || !words.trim() || words === defaultValue) {
      return;
    }

    if (!keepsMaterial) {
      early.current = words;
      return;
    }

    if (onPaste({ files: [], selectionLength: 0, text: words, words: "" })) {
      goal.replace("");
    }
  });

  useLayoutEffect(() => {
    takeEarlyPaste();
  }, []);

  /** On send: true when the early paste went on, so the words aren't sent as a goal. */
  const sendEarlyPaste = () => {
    const words = goal.field.ref.current?.value ?? "";
    const paste = toEarlyPaste({ early: early.current, words });
    early.current = null;

    if (paste && onPaste?.(paste)) {
      goal.replace("");
      return true;
    }

    return false;
  };

  return { maxLength: mounted ? MAX_GOAL_PROMPT_LENGTH : undefined, sendEarlyPaste };
}

/**
 * The box a goal is typed in on every app page that starts one (Today, the Plan, the buddy): "I want
 * to", an example from the learner's own country, the learner's material under the words, then the
 * box's own controls (`children`), which take the line under them when the box is narrow. A long
 * paste, a lone link and a file go to `onPaste` and `onDropFiles`, so nothing is cut at the limit.
 */
export function GoalBox({
  children,
  defaultValue,
  goal,
  id,
  material,
  onDropFiles,
  onPaste,
  onUndo,
  readOnly = false,
}: {
  children?: React.ReactNode;
  defaultValue?: string;
  goal: Pick<GoalAction, "action" | "field" | "replace">;
  /** The form's id, for a submit button drawn outside the box. */
  id?: string;
  material?: React.ReactNode;
  onDropFiles?: (files: File[]) => void;
  onPaste?: GoalPasteHandler;
  /** Undo right after a paste became material; true when it took the undo. */
  onUndo?: () => boolean;
  /** While a goal waits on its material: the words it went with can't change under it. */
  readOnly?: boolean;
}) {
  const t = useExtracted();
  const example = useLocalGoalExample();
  const inputId = useId();
  const exampleId = useId();
  const [dragging, setDragging] = useState(false);

  const { maxLength, sendEarlyPaste } = useEarlyPaste({
    defaultValue,
    goal,
    keepsMaterial: material !== undefined,
    onPaste,
  });

  const exampleText = t({
    description:
      "Each branch names its own exam as people there call it (共通テスト, 수능): keep that exam in it, never another country's.",
    message:
      "{exam, select, abitur {pass the Abitur, speak {language}…} bac {pass the bac, speak {language}…} enem {pass the ENEM, speak {language}…} exani {pass the EXANI-II, speak {language}…} kyotsu {do well on the Common Test, speak {language}…} matura {pass the matura, speak {language}…} maturita {pass the maturità, speak {language}…} suneung {do well on the CSAT, speak {language}…} yks {do well on the YKS, speak {language}…} other {pass the SAT, speak {language}…}}",
    values: example,
  });

  return (
    <GoalField
      // A press made while the page loaded is replayed into the action, not `onSubmit`.
      action={(data) => {
        if (readOnly || !sendEarlyPaste()) {
          goal.action(data);
        }
      }}
      className="data-dragging:inset-ring-ring data-dragging:ring-ring/50 @container grid grid-cols-[minmax(0,1fr)_auto] data-dragging:ring-[3px]"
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
      <div className="col-span-2 row-start-1 flex min-w-0 flex-wrap items-start gap-x-2 @xl:col-span-1">
        <GoalFieldLabel htmlFor={inputId}>{t("I want to")}</GoalFieldLabel>

        <div className="group/goal grid min-w-0 grow basis-3/5">
          <GoalFieldExample id={exampleId}>{exampleText}</GoalFieldExample>
          <GoalFieldText
            aria-describedby={exampleId}
            autoFocusOnPointer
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

      <div className="col-span-2 row-start-3 flex items-center justify-end gap-1 empty:hidden @xl:col-span-1 @xl:col-start-2 @xl:row-start-1">
        {children}
      </div>
    </GoalField>
  );
}
