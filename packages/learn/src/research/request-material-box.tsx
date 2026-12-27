"use client";

import { MAX_GOAL_SOURCES } from "@zoonk/core/goals/goal-input-limits";
import { MAX_PASTED_TEXT_LENGTH } from "@zoonk/core/library/sources/source-limits";
import { Button } from "@zoonk/ui/components/button";
import { DrawerContent, DrawerFooter } from "@zoonk/ui/components/drawer";
import { useKeptTyping } from "@zoonk/ui/hooks/use-kept-typing";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { use, useId, useRef, useState } from "react";
import { useMainActionVariant } from "../_components/suggestion";
import { useFocusOnRemovedControl } from "../_components/suggestion-focus";
import { PresentationContext } from "../_components/suggestion-presentation";
import {
  AddedAnnouncement,
  AttachFailureNotice,
  UploadAllowance,
} from "../onboarding/entry/attach-notices";
import { AttachedChips } from "../onboarding/entry/attached-chips";
import { GoalField } from "../onboarding/entry/goal-field";
import { type StartAttachment } from "../onboarding/entry/material-goal";
import { Paperclip } from "../onboarding/entry/paperclip";
import { toPastedMaterial } from "../onboarding/entry/pasted-material";
import { useAttachMaterial } from "../onboarding/entry/use-attach-material";
import { type AttachedSource, type GoalAttachActions } from "../onboarding/onboarding-actions";

type RequestMaterialBoxProps = {
  action: string;
  attach: GoalAttachActions;
  busy: boolean;
  instructions?: React.ReactNode;
  language: string;
  onReady: (sources: [AttachedSource, ...AttachedSource[]]) => void;
  retained?: AttachedSource[];
};

function useMaterialFocus() {
  const field = useRef<HTMLFormElement>(null);
  const submitButton = useRef<HTMLButtonElement>(null);

  useFocusOnRemovedControl(
    field,
    () => field.current?.querySelector("textarea") ?? submitButton.current,
  );

  return { field, submitButton };
}

/** With `retained`, even empty, the box takes as many pieces as a goal can; without, one. */
export function useMaterialDraft({
  attach,
  canAttach = true,
  language,
  retained,
}: Pick<RequestMaterialBoxProps, "attach" | "language"> & {
  canAttach?: boolean;
  retained?: StartAttachment[];
}) {
  const [items, setItems] = useState<StartAttachment[]>(retained ?? []);
  const [added, setAdded] = useState<AttachedSource | null>(null);
  const [words, setWords] = useState("");
  const [sending, setSending] = useState(false);
  const typed = words.trim();

  const material = useAttachMaterial({
    attach,
    canAttach,
    items,
    language,
    maxSources: retained ? MAX_GOAL_SOURCES : 1,
    onAdded: setAdded,
    setItems,
  });

  const canType = material.left > 0 || Boolean(retained && typed);
  const hasNew = items.some((item) => !retained?.some((source) => source.id === item.id));
  const canSend = canType && typed ? material.left > 0 : hasNew;

  const send = async ({ busy, onReady }: Pick<RequestMaterialBoxProps, "busy" | "onReady">) => {
    if (!canSend || sending || busy) {
      return;
    }

    setSending(true);
    const ready = await material.prepare(canType ? typed : undefined);
    setSending(false);
    const [source, ...rest] = ready ?? [];

    // The words stay until the answer lands: the card replaces the box once it's answered.
    if (source) {
      onReady([source, ...rest]);
    }
  };

  return { added, canSend, canType, items, material, send, sending, setItems, setWords, words };
}

export function RequestMaterialBox(props: RequestMaterialBoxProps) {
  const draft = useMaterialDraft(props);
  return <MaterialField {...props} draft={draft} />;
}

/** The words, files and links that are the material, with what it couldn't take said under them. */
export function MaterialBox({
  children,
  compact = false,
  draft,
  field,
  formId,
  onSubmit,
}: {
  /** The box's own row of controls. */
  children?: React.ReactNode;
  compact?: boolean;
  draft: ReturnType<typeof useMaterialDraft>;
  field?: React.Ref<HTMLFormElement>;
  formId: string;
  onSubmit: () => void;
}) {
  const t = useExtracted();
  const inputId = useId();
  const { added, canType, items, material, setWords, words } = draft;
  const kept = useKeptTyping({ value: words });

  return (
    <div className="flex flex-col gap-3">
      <GoalField
        id={formId}
        ref={field}
        className="flex-col items-stretch"
        onDragOver={(event) => {
          if (event.dataTransfer.types.includes("Files")) {
            event.preventDefault();
          }
        }}
        onDrop={(event) => {
          if (event.dataTransfer.types.includes("Files")) {
            event.preventDefault();
            material.addFiles([...event.dataTransfer.files]);
          }
        }}
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        {items.length > 0 && <AttachedChips items={items} onRemove={material.remove} />}
        {canType && (
          <>
            <label className="sr-only" htmlFor={inputId}>
              {t("Your material")}
            </label>
            <textarea
              className={cn(
                "placeholder:text-muted-foreground field-sizing-content max-h-48 min-h-12 w-full resize-none bg-transparent outline-none",
                compact ? "text-xs" : "text-base",
              )}
              id={inputId}
              maxLength={MAX_PASTED_TEXT_LENGTH}
              onChange={(event) => setWords(event.target.value)}
              onPaste={(event) => {
                const { selectionEnd, selectionStart, value } = event.currentTarget;
                const pasted = event.clipboardData.getData("text/plain");
                const files = [...event.clipboardData.files];
                const alone = toPastedMaterial({ pasted, selectionLength: 0, wordsLength: 0 });

                // A paste that would be words on its own stays words: the box takes long notes.
                if (files.length === 0 && alone.kind === "inline") {
                  return;
                }

                // The words here are the material, so a paste that becomes a chip takes them with it.
                const handled = material.paste({
                  files,
                  onTaken: () => setWords(""),
                  selectionLength: value.length,
                  text: `${value.slice(0, selectionStart)}${pasted}${value.slice(selectionEnd)}`,
                  words: value,
                });

                if (handled) {
                  event.preventDefault();
                }
              }}
              placeholder={material.capped ? t("Your text") : t("Paste the text, or attach a file")}
              value={words}
              {...kept}
            />
          </>
        )}

        {children}
      </GoalField>

      <AddedAnnouncement added={added} attached={items} />
      <AttachFailureNotice failure={material.failure} />
      <UploadAllowance capped={material.capped} failure={material.failure} />
    </div>
  );
}

export function MaterialField({
  action,
  busy,
  draft,
  instructions,
  onReady,
  retained,
}: Omit<RequestMaterialBoxProps, "attach" | "language"> & {
  draft: ReturnType<typeof useMaterialDraft>;
}) {
  const t = useExtracted();
  const formId = useId();
  const { field, submitButton } = useMaterialFocus();
  const { canSend, material, send, sending } = draft;
  const mainVariant = useMainActionVariant();
  const panel = !retained && use(PresentationContext) === "panel";
  const variant = retained ? "default" : mainVariant;
  const size = panel ? "sm" : "lg";

  const submit = (
    <Button
      variant={variant}
      size={size}
      form={formId}
      ref={submitButton}
      busy={busy || sending}
      disabled={!canSend}
      focusableWhenDisabled
      type="submit"
    >
      {retained ? action : t("Send")}
    </Button>
  );

  const box = (
    <MaterialBox
      compact={panel}
      draft={draft}
      field={field}
      formId={formId}
      onSubmit={() => void send({ busy, onReady })}
    >
      <div className={cn("flex items-center gap-2", !retained && "justify-end")}>
        {retained && !material.capped && material.left > 0 && (
          <Paperclip
            canAttach
            edge="start"
            full={false}
            onAsk={material.askAccount}
            onFiles={material.addFiles}
          />
        )}
        {!retained &&
          (canSend || material.capped ? (
            submit
          ) : (
            <Paperclip
              canAttach
              full={busy || sending}
              multiple={false}
              onAsk={material.askAccount}
              onFiles={material.addFiles}
              size={size}
              variant={variant}
            >
              {action}
            </Paperclip>
          ))}
      </div>
    </MaterialBox>
  );

  return retained ? (
    <>
      <DrawerContent className="pt-1">{box}</DrawerContent>
      <DrawerFooter>{submit}</DrawerFooter>
    </>
  ) : (
    <>
      {!material.capped && instructions}
      {box}
    </>
  );
}
