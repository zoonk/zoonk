"use client";

import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { PaperclipIcon } from "lucide-react";
import { useId } from "react";
import {
  GOAL_FIELD_STACKED_CLASS,
  GoalField,
  GoalFieldExample,
  GoalFieldLabel,
  GoalFieldSubmit,
  GoalFieldText,
  type useGoalFieldAction,
} from "../onboarding/entry/goal-field";

export type ToolBoxField = ReturnType<typeof useGoalFieldAction>;

export { useGoalFieldAction as useToolBoxField } from "../onboarding/entry/goal-field";

/**
 * A free tool's one box, the goal box's shape with the tool's own words: its label before what's
 * typed ("A mind map of"), an example, a paperclip for the learner's own material and the tool's
 * button. The tool page, the app and the result's "make another" all draw this one piece.
 */
export function ToolBox({
  attach,
  busy = false,
  className,
  defaultValue,
  example,
  field,
  id,
  label,
  maxLength,
  submit,
}: {
  /** The paperclip; left out where material can't be added. */
  attach?: {
    expanded: boolean;
    label: string;
    onPress: () => void;
    ref?: React.Ref<HTMLButtonElement>;
  };
  busy?: boolean;
  className?: string;
  /** Words already in the box, such as a request sent again. */
  defaultValue?: string;
  example: string;
  field: ToolBoxField;
  id?: string;
  label: string;
  maxLength: number;
  /** The button's words, which can change with what's in the box ("Explain this page"). */
  submit: string;
}) {
  const inputId = useId();
  const exampleId = useId();

  return (
    <GoalField
      action={field.action}
      aria-busy={busy}
      className={cn(
        GOAL_FIELD_STACKED_CLASS,
        "@container grid grid-cols-[minmax(0,1fr)_auto]",
        className,
      )}
      id={id}
    >
      <div className="col-span-2 flex min-w-0 items-start gap-2 @xl:col-span-1">
        <GoalFieldLabel htmlFor={inputId}>{label}</GoalFieldLabel>

        <div className="group/goal grid min-w-0 flex-1">
          <GoalFieldExample id={exampleId}>{example}</GoalFieldExample>
          <GoalFieldText
            aria-describedby={exampleId}
            className="col-start-1 row-start-1 contain-inline-size"
            defaultValue={defaultValue}
            id={inputId}
            maxLength={maxLength}
            // A blank placeholder makes `:placeholder-shown` say whether the box is empty.
            placeholder=" "
            readOnly={busy}
            {...field.field}
          />
        </div>
      </div>

      <div className="col-span-2 mt-2 flex items-center justify-end gap-1 @xl:col-span-1 @xl:mt-0 @xl:self-end">
        {attach && (
          <Button
            aria-expanded={attach.expanded}
            aria-label={attach.label}
            className="text-muted-foreground me-auto shrink-0 @xl:me-0"
            disabled={busy}
            edge="start"
            focusableWhenDisabled
            onClick={attach.onPress}
            ref={attach.ref}
            size="icon-lg"
            type="button"
            variant="ghost"
          >
            <PaperclipIcon aria-hidden="true" />
          </Button>
        )}

        <GoalFieldSubmit busy={busy} disabled={field.disabled}>
          {submit}
        </GoalFieldSubmit>
      </div>
    </GoalField>
  );
}
