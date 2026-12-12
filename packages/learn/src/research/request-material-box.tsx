"use client";

import { MAX_PASTED_TEXT_LENGTH } from "@zoonk/core/library/sources/source-limits";
import { Button } from "@zoonk/ui/components/button";
import { FileButton } from "@zoonk/ui/components/file-button";
import { useKeptTyping } from "@zoonk/ui/hooks/use-kept-typing";
import { PaperclipIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { useMainActionVariant } from "../_components/suggestion";
import {
  AttachFailureNotice,
  UploadsLeft,
  UploadsLimit,
  useShownUploads,
} from "../onboarding/entry/attach-notices";
import { AttachedChips } from "../onboarding/entry/attached-chips";
import { GoalField } from "../onboarding/entry/goal-field";
import { type StartAttachment } from "../onboarding/entry/material-goal";
import { toPastedMaterial } from "../onboarding/entry/pasted-material";
import { ACCEPTED_FILES, useAttachMaterial } from "../onboarding/entry/use-attach-material";
import { type AttachedSource, type GoalAttachActions } from "../onboarding/onboarding-actions";

/**
 * One piece of material for a request: words typed or pasted in the box, or one file, photo, link
 * or long paste in its place. The send button carries the request's own action.
 */
export function RequestMaterialBox({
  action,
  attach,
  busy,
  language,
  onSource,
}: {
  action: string;
  attach: GoalAttachActions;
  busy: boolean;
  language: string;
  onSource: (source: AttachedSource) => void;
}) {
  const t = useExtracted();
  const inputId = useId();
  const uploads = useShownUploads();
  const capped = Boolean(uploads?.limit);
  const [items, setItems] = useState<StartAttachment[]>([]);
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
    maxSources: 1,
    onAdded: () => null,
    setItems,
  });

  const send = async () => {
    setSending(true);
    const ready = await material.prepare(items.length === 0 ? typed : undefined);
    setSending(false);
    const [source] = ready ?? [];

    // The words stay until the answer lands: the card replaces the box once it's answered.
    if (source) {
      onSource(source);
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
        requestedMaterial={items[0] ?? null}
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
        {items.length > 0 ? (
          <AttachedChips items={items} onRemove={material.remove} />
        ) : (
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
          {capped || items.length > 0 ? (
            <span />
          ) : (
            <FileButton
              accept={ACCEPTED_FILES}
              aria-label={t("Add a file or a photo")}
              className="text-muted-foreground"
              onChange={(event) => {
                const files = [...(event.target.files ?? [])];
                event.target.value = "";
                material.addFiles(files);
              }}
              size="icon-lg"
              variant="ghost"
            >
              <PaperclipIcon aria-hidden="true" />
            </FileButton>
          )}

          <Button
            variant={variant}
            busy={busy || sending}
            disabled={items.length === 0 && !typed}
            focusableWhenDisabled
            type="submit"
          >
            {action}
          </Button>
        </div>
      </GoalField>

      <AttachFailureNotice failure={material.failure} />
      {capped && <UploadsLimit />}
      {!capped && uploads && <UploadsLeft allowance={uploads.allowance} />}
    </div>
  );
}
