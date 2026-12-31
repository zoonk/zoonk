"use client";

import { ComposerBox } from "@zoonk/learn/onboarding/entry/goal-box";
import { OnDemandToolChips } from "@zoonk/learn/tools/on-demand-attachments";
import { ToolPaperclip } from "@zoonk/learn/tools/tool-paperclip";
import { type ToolBoxState } from "@zoonk/learn/tools/use-tool-box";
import { EnterButton } from "@zoonk/ui/components/enter-button";
import { SearchIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";

const FIELD_CLASSES = {
  controls:
    "h-control col-span-1 col-start-2 row-start-1 flex-nowrap gap-1 self-start @xl:col-start-2",
  form: "min-h-control bg-background gap-x-0 gap-y-0 rounded-lg p-0",
  label: "text-muted-foreground h-control flex items-center py-0 ps-3",
  say: "col-span-1 flex-nowrap",
  words: "[&_textarea]:text-field ps-2 [&_textarea]:py-[calc((var(--control-height)-1.5rem)/2)]",
};

/**
 * One field for finding and for asking. What's typed narrows the page's courses, and its button sends
 * the same words, with a file or a link, to have a plan made of them.
 */
export function FinderField({
  box,
  isAsking,
  onType,
}: {
  box: ToolBoxState;
  /** There are words or a file to send. */
  isAsking: boolean;
  onType: (words: string) => void;
}) {
  const t = useExtracted();
  const formId = useId();

  const question = t({
    description:
      "In the empty field over a company's courses. What someone types there finds a course as they type, or is sent to have a plan made.",
    message: "What do you want to do?",
  });

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <ComposerBox
        classNames={FIELD_CLASSES}
        defaultValue={box.defaultValue}
        goal={box.field}
        id={formId}
        label={
          <>
            <SearchIcon aria-hidden="true" className="size-4 shrink-0" />
            <span className="sr-only">{question}</span>
          </>
        }
        material={
          box.attached.length > 0 && (
            <div className="px-2 pb-2">
              <OnDemandToolChips box={box} />
            </div>
          )
        }
        onDropFiles={box.material.addFiles}
        onPaste={box.pasted.paste}
        onType={onType}
        onUndo={box.pasted.undo}
        placeholder={question}
        readOnly={box.sending}
      >
        <ToolPaperclip box={box} label={t("Add a file or link")} />
        {isAsking && (
          <EnterButton
            busy={box.sending}
            className="me-1.5 max-lg:hidden"
            data-action-name="build-plan"
            enter="host"
            size="xs"
            type="submit"
          >
            {t("Build my plan")}
          </EnterButton>
        )}
      </ComposerBox>
      {isAsking && (
        // oxlint-disable-next-line zoonk/main-action-in-bar -- The field's own button, under it where the field is too narrow to hold it.
        <EnterButton
          busy={box.sending}
          className="w-full lg:hidden"
          data-action-name="build-plan"
          enter="host"
          form={formId}
          type="submit"
        >
          {t("Build my plan")}
        </EnterButton>
      )}
    </div>
  );
}
