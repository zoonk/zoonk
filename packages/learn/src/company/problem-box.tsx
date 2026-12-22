"use client";

import { Button } from "@zoonk/ui/components/button";
import { ArrowUpIcon, PaperclipIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { EnterButton } from "../_components/enter-button";
import { ComposerBox } from "../onboarding/entry/goal-box";
import { Paperclip } from "../onboarding/entry/paperclip";
import { ToolChips, ToolNotices } from "../tools/tool-attachments";
import { type ToolBoxState } from "../tools/use-tool-box";
import { useWantLabel } from "./want-label";

/** Its controls keep a line of their own under the words, since the box is the page's one question. */
export const COMPANY_BOX_CLASSES = {
  controls:
    "@xl:col-span-2 @xl:col-start-1 @xl:row-start-3 justify-between pt-3 [&>:first-child]:-ms-3",
  form: "rounded-2xl p-4 shadow-[0_1px_2px_rgb(0_0_0/0.04),0_12px_32px_-16px_rgb(0_0_0/0.18)] sm:p-5",
  label: "sm:text-xl",
  say: "@xl:col-span-2 min-h-16 content-start sm:[&_:is(textarea,[data-slot=goal-example])]:text-xl",
};

/** A button with words where there's room, and an arrow on a phone. */
export function CompanyBoxButton({ busy, label }: { busy: boolean; label: string }) {
  return (
    <>
      <EnterButton
        className="shrink-0 grow-0 basis-auto max-sm:hidden"
        busy={busy}
        enter="host"
        size="lg"
        type="submit"
      >
        {label}
      </EnterButton>
      <Button
        aria-label={label}
        busy={busy}
        className="sm:hidden"
        icon={<ArrowUpIcon aria-hidden="true" />}
        size="icon-lg"
        type="submit"
      />
    </>
  );
}

/**
 * A company page's one question: what the person wants to get done, in words, a file or a link.
 * `box` is a free tool's own state, so a guest's photo or page goes with it too.
 */
export function ProblemBox({ box, example }: { box: ToolBoxState; example: string }) {
  const t = useExtracted();
  const hasMaterial = box.attached.length > 0;

  return (
    <div className="flex w-full min-w-0 flex-col gap-3">
      <ComposerBox
        classNames={{
          ...COMPANY_BOX_CLASSES,
          label: hasMaterial ? "sr-only" : COMPANY_BOX_CLASSES.label,
        }}
        defaultValue={box.defaultValue}
        example={example}
        goal={box.field}
        label={useWantLabel()}
        material={<ToolChips box={box} />}
        onDropFiles={box.material.addFiles}
        onPaste={box.pasted.paste}
        onUndo={box.pasted.undo}
        readOnly={box.sending}
      >
        {box.capped ? (
          <span />
        ) : (
          <Paperclip
            canAttach
            full={box.material.left <= 0}
            onAsk={box.material.askAccount}
            onFiles={box.material.addFiles}
            size="lg"
          >
            <span className="text-muted-foreground flex items-center gap-1.5">
              <PaperclipIcon aria-hidden="true" className="size-4 shrink-0" />
              {t("Add a file or link")}
            </span>
          </Paperclip>
        )}
        <CompanyBoxButton busy={box.sending} label={t("Build my plan")} />
      </ComposerBox>
      <ToolNotices box={box} />
    </div>
  );
}
