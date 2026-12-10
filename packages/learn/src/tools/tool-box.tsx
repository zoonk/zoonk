"use client";

import { ComposerBox } from "../onboarding/entry/goal-box";
import { GoalFieldSubmit } from "../onboarding/entry/goal-field";
import { Paperclip } from "../onboarding/entry/paperclip";
import { type ToolBoxState } from "./use-tool-box";

/**
 * A free tool's one box, the goal box's own with the tool's words: its label before what's typed
 * ("A mind map of"), an example, the learner's material (`chips`), a paperclip and the tool's
 * button. The tool page, the app and the result's "make another" all draw this one piece.
 */
export function ToolBox({
  attachLabel,
  box,
  chips,
  defaultValue,
  example,
  id,
  label,
  submit,
}: {
  attachLabel: string;
  box: ToolBoxState;
  chips?: React.ReactNode;
  /** Words already in the box, such as a request sent again. */
  defaultValue?: string;
  example: string;
  id?: string;
  label: string;
  /** The button's words, which can change with what's in the box ("Explain this page"). */
  submit: string;
}) {
  return (
    <ComposerBox
      defaultValue={defaultValue}
      example={example}
      goal={box.field}
      id={id}
      label={label}
      material={chips}
      onDropFiles={box.material.addFiles}
      onPaste={box.pasted.paste}
      onUndo={box.pasted.undo}
      readOnly={box.sending}
    >
      {!box.capped && (
        <Paperclip
          canAttach
          full={box.material.left <= 0}
          label={attachLabel}
          onAsk={box.material.askAccount}
          onFiles={box.material.addFiles}
        />
      )}

      <GoalFieldSubmit busy={box.sending} disabled={box.field.disabled}>
        {submit}
      </GoalFieldSubmit>
    </ComposerBox>
  );
}
