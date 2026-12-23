"use client";

import { fillField } from "@zoonk/ui/lib/fill-field";
import { MAX_GOAL_PROMPT_LENGTH } from "@zoonk/core/goals/goal-input-limits";
import { carryPastedMaterial } from "@zoonk/learn/onboarding/entry/carried-material";
import { takeEarlyPastes } from "@zoonk/learn/onboarding/entry/goal-box";
import {
  GoalField,
  GoalFieldExample,
  GoalFieldLabel,
  GoalFieldSubmit,
  GoalFieldText,
} from "@zoonk/learn/onboarding/entry/goal-field";
import { Link, useRouter } from "@zoonk/learner-web/i18n/navigation";
import { GOAL_PARAM, getGoalStartHref } from "@zoonk/learner-web/lib/goals/goal-start-hrefs";
import { useSendGoal } from "@zoonk/learner-web/lib/goals/use-send-goal";
import { useResetWhenDone } from "@zoonk/learner-web/lib/use-reset-when-done";
import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { useExtracted } from "next-intl";
import { type ReactNode, useId, useRef, useTransition } from "react";
import { PageStartMark } from "./page-start";
import { TypedGoalExamples } from "./typed-goal-examples";

function fillGoalField(field: HTMLTextAreaElement, words: string) {
  fillField(field, words);
  field.focus();
  field.setSelectionRange(words.length, words.length);
}

/** The goal box's field in the form with `formId`, for an example drawn outside the form. */
function findGoalField(formId: string): HTMLTextAreaElement | null {
  return (
    document
      .querySelector(`#${formId}`)
      ?.querySelector<HTMLTextAreaElement>(`textarea[name="${GOAL_PARAM}"]`) ?? null
  );
}

export function GoalExampleLink({
  active,
  children,
  className,
  formId,
  words,
}: {
  active?: boolean;
  children?: ReactNode;
  className: string;
  formId: string;
  words: string;
}) {
  return (
    <Link
      className={className}
      data-on={active || undefined}
      href={getGoalStartHref(words)}
      prefetch={false}
      onClick={(event) => {
        if (!event.metaKey && !event.ctrlKey && !event.shiftKey && event.button === 0) {
          const field = findGoalField(formId);

          if (field) {
            event.preventDefault();
            fillGoalField(field, words);
          }
        }
      }}
      rel="nofollow"
    >
      {children ?? words}
    </Link>
  );
}

/**
 * The goal box as the public site draws it (the bar): "I want to", the words, and "Build my plan".
 * Without scripts it's a plain GET form that only fills onboarding's box: reading a goal always
 * starts from a press. A narrow bar stacks, its words wrapping under the prefix. The button is
 * pressable at rest: pressed with nothing typed, it puts the cursor in the box. `noteId` names the
 * line under the bar (`StartFreeNote`), wherever the page draws it.
 */
export function GoalForm({
  action,
  defaultValue,
  example,
  examples,
  id,
  noteId,
  promptOnly = false,
}: {
  action: string;
  /** Words already in the box after "I want to", for the visitor to send or change. */
  defaultValue?: string;
  example: ReactNode;
  /** Goals typed into the empty box one after another, in place of the still example; `example` is what a screen reader hears. */
  examples?: readonly string[];
  id: string;
  noteId?: string;
  promptOnly?: boolean;
}) {
  const t = useExtracted("publicGoal");
  const router = useRouter();
  const fieldId = useId();
  const exampleId = useId();
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const mounted = useIsMounted();
  const send = useSendGoal();
  const [sending, startSending] = useTransition();
  const reset = useResetWhenDone();

  return (
    <div className="st-bar" key={reset.key}>
      <GoalField
        action={action}
        aria-busy={sending}
        className="st-bar-form"
        id={id}
        method="get"
        // With scripts the press checks the words itself: an empty one focuses the box, and a paste made before then can be past the limit.
        noValidate={mounted}
        onSubmit={(event) => {
          event.preventDefault();
          const field = fieldRef.current;
          const goal = field?.value.trim() ?? "";

          if (!field || !goal) {
            field?.focus();
            return;
          }

          if (sending) {
            return;
          }

          // What was pasted before the page's code arrived stayed in the box; sent, it goes on as a paste would, with the words typed beside it.
          const carried = takeEarlyPastes({ field, onPaste: carryPastedMaterial }) !== null;
          reset.done();
          startSending(() => (carried ? router.push("/start") : send(goal)));
        }}
      >
        <div className="st-bar-say" data-prompt={promptOnly || undefined}>
          <GoalFieldLabel className="st-bar-label" htmlFor={fieldId}>
            {t("I want to")}
          </GoalFieldLabel>

          <div className="st-bar-words group/goal">
            <GoalFieldExample id={exampleId} said={examples && example}>
              {examples ? <TypedGoalExamples examples={examples} field={fieldRef} /> : example}
            </GoalFieldExample>

            <GoalFieldText
              aria-describedby={noteId ? `${exampleId} ${noteId}` : exampleId}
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
              placeholder={promptOnly ? "…" : " "}
              readOnly={sending}
              ref={fieldRef}
              required
            />
          </div>
        </div>

        <GoalFieldSubmit busy={sending} className="st-bar-go" data-action-name="build-plan">
          <PageStartMark />
          {t("Build my plan")}
        </GoalFieldSubmit>
      </GoalField>
    </div>
  );
}
