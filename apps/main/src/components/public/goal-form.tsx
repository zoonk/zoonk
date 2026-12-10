"use client";

import { useRouter } from "@/i18n/navigation";
import { useSendGoal } from "@/lib/goals/use-send-goal";
import { GOAL_PARAM, getGoalStartHref } from "@/lib/public/public-hrefs";
import { useResetWhenDone } from "@/lib/use-reset-when-done";
import { MAX_GOAL_PROMPT_LENGTH } from "@zoonk/core/goals/goal-input-limits";
import { carryPastedMaterial } from "@zoonk/learn/onboarding/entry/carried-material";
import { takeEarlyPastes } from "@zoonk/learn/onboarding/entry/goal-box";
import {
  GOAL_FIELD_STACKED_CLASS,
  GoalField,
  GoalFieldExample,
  GoalFieldLabel,
  GoalFieldSubmit,
  GoalFieldText,
} from "@zoonk/learn/onboarding/entry/goal-field";
import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import {
  type ReactNode,
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
  useTransition,
} from "react";
import { PageStartMark } from "./page-start";

export type GoalFormExample = { id: string; mark: ReactNode; words: string };

/** Writes an example into a goal box as if typed, so the visitor can send it or change it first. */
function fillGoalField(field: HTMLTextAreaElement, words: string) {
  field.value = words;
  field.dispatchEvent(new Event("input", { bubbles: true }));
  field.focus();
  field.setSelectionRange(words.length, words.length);
}

/** For an example outside the form, such as a "Try:" chip on a card: fills the form with `formId`. */
export function fillGoalForm({ formId, words }: { formId: string; words: string }) {
  const field = document
    .querySelector(`#${formId}`)
    ?.querySelector<HTMLTextAreaElement>(`textarea[name="${GOAL_PARAM}"]`);

  if (field) {
    fillGoalField(field, words);
  }
}

/**
 * An example opens the start screen with its words in the box. With scripts it writes them into
 * this box instead, so the visitor can send them or change them first.
 */
function GoalExampleRow({
  example,
  onPick,
  picked,
  sentence,
}: {
  example: GoalFormExample;
  onPick: (example: GoalFormExample) => void;
  picked: boolean;
  sentence: string;
}) {
  return (
    <li>
      <a
        data-picked={picked || undefined}
        className="text-foreground hover:bg-muted/60 data-picked:bg-muted focus-visible:ring-ring/50 flex min-h-11 items-center gap-3.5 rounded-lg px-3 py-2.5 outline-none focus-visible:ring-[3px]"
        href={getGoalStartHref(example.words)}
        // oxlint-disable-next-line zoonk/held-press-control -- A plain press fills the form in place; a modified press or a page without scripts keeps the link's own navigation to the start.
        onClick={(event) => {
          if (!event.metaKey && !event.ctrlKey && !event.shiftKey && event.button === 0) {
            event.preventDefault();
            onPick(example);
          }
        }}
        rel="nofollow"
      >
        <span aria-hidden="true" className="flex shrink-0 [&_svg]:size-4">
          {example.mark}
        </span>
        <span className="text-reading min-w-0 text-balance">
          {sentence} {example.words}
        </span>
      </a>
    </li>
  );
}

/**
 * Without scripts it's a plain GET form that only fills onboarding's box: reading a goal always
 * starts from a tap. On a phone the button has its own row from the start, and from `sm` it sits
 * beside the words when the example fits there on one line, so what the visitor types or picks
 * never moves what's under it. `stacked` keeps it on its own row at every size, so sibling pages
 * whose examples differ in length draw one field. The button is pressable at rest: pressed with
 * nothing typed, it puts the cursor in the box.
 */
export function GoalForm({
  action,
  defaultValue,
  example,
  examples,
  id,
  note,
  stacked = false,
}: {
  action: string;
  /** Words already in the box after "I want to", for the visitor to send or change. */
  defaultValue?: string;
  example: ReactNode;
  examples?: GoalFormExample[];
  id: string;
  note?: ReactNode;
  stacked?: boolean;
}) {
  const t = useExtracted("publicGoal");
  const router = useRouter();
  const fieldId = useId();
  const exampleId = useId();
  const lineId = useId();
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const mounted = useIsMounted();
  const send = useSendGoal();
  const [sending, startSending] = useTransition();
  const reset = useResetWhenDone();
  const [picked, setPicked] = useState<string | null>(null);

  // A paste made before the page's code arrived goes on as one would, with the words typed beside it.
  const takeEarlyPaste = useEffectEvent(() => {
    const field = fieldRef.current;

    if (field && takeEarlyPastes({ field, onPaste: carryPastedMaterial }) !== null) {
      router.push("/start");
    }
  });

  useEffect(() => {
    takeEarlyPaste();
  }, []);

  const pick = (choice: GoalFormExample) => {
    const field = fieldRef.current;

    if (!field) {
      return;
    }

    fillGoalField(field, choice.words);
    setPicked(choice.id);
  };

  return (
    <div className="flex w-full flex-col gap-4" key={reset.key}>
      <PageStartMark />
      <GoalField
        action={action}
        aria-busy={sending}
        className={cn(
          GOAL_FIELD_STACKED_CLASS,
          "flex-col items-stretch sm:flex-row sm:flex-wrap sm:items-end sm:justify-end sm:gap-2 sm:p-3",
        )}
        id={id}
        method="get"
        // With scripts an empty press focuses the box instead of the browser's own warning.
        noValidate={mounted}
        onSubmit={(event) => {
          event.preventDefault();
          const goal = fieldRef.current?.value.trim() ?? "";

          if (!goal) {
            fieldRef.current?.focus();
            return;
          }

          if (!sending) {
            reset.done();
            startSending(() => send(goal));
          }
        }}
      >
        <div
          className={cn(
            "flex min-w-0 flex-auto flex-wrap items-start gap-x-2",
            stacked && "basis-full",
          )}
        >
          <GoalFieldLabel htmlFor={fieldId}>{t("I want to")}</GoalFieldLabel>

          <div className="group/goal grid min-w-0 grow basis-3/5">
            <GoalFieldExample id={exampleId}>{example}</GoalFieldExample>

            <GoalFieldText
              aria-describedby={note ? `${exampleId} ${lineId}` : exampleId}
              className="col-start-1 row-start-1 contain-inline-size"
              defaultValue={defaultValue}
              id={fieldId}
              // Out of the server's HTML, where a browser would cut a paste made before scripts load.
              maxLength={mounted ? MAX_GOAL_PROMPT_LENGTH : undefined}
              name={GOAL_PARAM}
              onFocus={() => router.prefetch("/start")}
              onPaste={(event) => {
                const field = event.currentTarget;

                const carried = carryPastedMaterial({
                  files: [],
                  selectionLength: field.selectionEnd - field.selectionStart,
                  text: event.clipboardData.getData("text/plain"),
                  words: field.value,
                });

                if (carried) {
                  event.preventDefault();
                  router.push("/start");
                }
              }}
              onInput={(event) => {
                const words = event.currentTarget.value;

                setPicked((current) =>
                  examples?.find((item) => item.id === current)?.words === words ? current : null,
                );
              }}
              // A blank placeholder makes `:placeholder-shown` say whether the box is empty.
              placeholder=" "
              readOnly={sending}
              ref={fieldRef}
              required
            />
          </div>
        </div>

        <GoalFieldSubmit
          busy={sending}
          className="w-full sm:w-auto sm:self-end"
          data-action-name="build-plan"
        >
          {t("Build my plan")}
        </GoalFieldSubmit>
      </GoalField>

      {note && (
        // Centered under the phone's full-width button, then on the column's start edge.
        <p
          className={cn(
            "text-muted-foreground text-compact text-center sm:text-start",
            examples?.length ? "-mt-2" : "-mt-1",
          )}
          id={lineId}
        >
          {note}
        </p>
      )}

      {examples && examples.length > 0 && (
        <ul aria-label={t("Examples")} className={cn("flex flex-col", note ? "-mt-1" : "-mt-2")}>
          {examples.map((item) => (
            <GoalExampleRow
              example={item}
              key={item.id}
              onPick={pick}
              picked={picked === item.id}
              sentence={t("I want to")}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
