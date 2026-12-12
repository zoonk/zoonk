"use client";

import { MAX_GOAL_SOURCES } from "@zoonk/core/goals/goal-input-limits";
import { MAX_PASTED_TEXT_LENGTH } from "@zoonk/core/library/sources/source-limits";
import { Button } from "@zoonk/ui/components/button";
import { useKeptTyping } from "@zoonk/ui/hooks/use-kept-typing";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { useMainActionVariant } from "../_components/suggestion";
import {
  AttachFailureNotice,
  UploadAllowance,
  useShownUploads,
} from "../onboarding/entry/attach-notices";
import { AttachedChips } from "../onboarding/entry/attached-chips";
import { GoalField } from "../onboarding/entry/goal-field";
import { type StartAttachment } from "../onboarding/entry/material-goal";
import { Paperclip } from "../onboarding/entry/paperclip";
import { toPastedMaterial } from "../onboarding/entry/pasted-material";
import { useAttachMaterial } from "../onboarding/entry/use-attach-material";
import { type AttachedSource, type GoalAttachActions } from "../onboarding/onboarding-actions";

/** One answer for a document request, or the goal's material when replacing unreadable sources. */
export function RequestMaterialBox({
  action,
  attach,
  busy,
  language,
  onReady,
  retained,
}: {
  action: string;
  attach: GoalAttachActions;
  busy: boolean;
  language: string;
  onReady: (sources: [AttachedSource, ...AttachedSource[]]) => void;
  retained?: AttachedSource[];
}) {
  const t = useExtracted();
  const inputId = useId();
  const uploads = useShownUploads();
  const capped = Boolean(uploads?.limit);
  const [items, setItems] = useState<StartAttachment[]>(retained ?? []);
  const [words, setWords] = useState("");
  const kept = useKeptTyping({ value: words });
  const [sending, setSending] = useState(false);
  const typed = words.trim();
  // Beside a page's own main action, as on Today, the card's answer gives way to it.
  const variant = useMainActionVariant();

  const material = useAttachMaterial({
    attach,
    canAttach: true,
    items,
    language,
    linksCapped: capped,
    maxSources: retained ? MAX_GOAL_SOURCES : 1,
    onAdded: () => null,
    setItems,
  });

  const canType = material.left > 0 || Boolean(retained && typed);
  const hasNew = items.some((item) => !retained?.some((source) => source.id === item.id));
  const canSend = canType && typed ? material.left > 0 : hasNew;

  const send = async () => {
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

  return (
    <div className="flex flex-col gap-3">
      <GoalField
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
          void send();
        }}
      >
        {items.length > 0 && <AttachedChips items={items} onRemove={material.remove} />}
        {canType && (
          <>
            <label className="sr-only" htmlFor={inputId}>
              {t("Your material")}
            </label>
            <textarea
              className="placeholder:text-muted-foreground field-sizing-content max-h-48 min-h-12 w-full resize-none bg-transparent text-base outline-none"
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
              placeholder={t("Paste the text, or attach a file")}
              value={words}
              {...kept}
            />
          </>
        )}

        <div className="flex items-center justify-between gap-2">
          {capped || material.left === 0 ? (
            <span />
          ) : (
            <Paperclip
              canAttach
              full={false}
              multiple={Boolean(retained)}
              onAsk={material.askAccount}
              onFiles={material.addFiles}
            />
          )}

          <Button
            variant={variant}
            busy={busy || sending}
            disabled={!canSend}
            focusableWhenDisabled
            type="submit"
          >
            {action}
          </Button>
        </div>
      </GoalField>

      <AttachFailureNotice failure={material.failure} />
      <UploadAllowance capped={capped} failure={material.failure} />
    </div>
  );
}
