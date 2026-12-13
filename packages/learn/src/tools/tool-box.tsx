"use client";

import { ComposerBox, type ComposerBoxClassNames } from "../onboarding/entry/goal-box";
import { GoalFieldSubmit } from "../onboarding/entry/goal-field";
import { Paperclip } from "../onboarding/entry/paperclip";
import { type ToolBoxState } from "./use-tool-box";

/** A page that draws the box in its own look, such as the public site's bar, names its parts. */
export type ToolBoxClassNames = ComposerBoxClassNames & { submit?: string };

/**
 * A free tool's one box, the goal box's own with the tool's words: its label before what's typed
 * ("A mind map of"), an example, the learner's material (`chips`), a paperclip and the tool's
 * button. The tool page, the app and the result's "make another" all draw this one piece.
 */
export function ToolBox({
  attachLabel,
  box,
  chips,
  classNames,
  example,
  id,
  label,
  submit,
}: {
  attachLabel: string;
  box: ToolBoxState;
  chips?: React.ReactNode;
  classNames?: ToolBoxClassNames;
  example: string;
  id?: string;
  label: string;
  submit: string;
}) {
  return (
    <ComposerBox
      classNames={classNames}
      defaultValue={box.defaultValue}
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

      <GoalFieldSubmit busy={box.sending} className={classNames?.submit}>
        {submit}
      </GoalFieldSubmit>
    </ComposerBox>
  );
}
