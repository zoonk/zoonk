"use client";

import { Button } from "@zoonk/ui/components/button";
import { SendIcon } from "@zoonk/ui/components/send-icon";
import { Textarea } from "@zoonk/ui/components/textarea";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { TALK_BAR_CLASS } from "./practice-parts";

const MAX_CHARACTERS = 1000;

/** Where a message is written: to whoever they practice with, or back to a colleague who showed one. */
export function MessageField({
  canSend: isOpen = true,
  children,
  defaultValue = "",
  isFocused = true,
  isWaiting = false,
  label,
  onSend,
}: {
  canSend?: boolean;
  /** Before the field, such as a hint. */
  children?: React.ReactNode;
  defaultValue?: string;
  /** It takes the focus as it opens. */
  isFocused?: boolean;
  isWaiting?: boolean;
  label: string;
  onSend: (text: string) => void;
}) {
  const t = useExtracted();
  const [text, setText] = useState(defaultValue);
  const canSend = text.trim() !== "" && isOpen;

  function send() {
    if (canSend) {
      onSend(text.trim());
      setText("");
    }
  }

  return (
    <form
      className={cn("flex items-end gap-2", TALK_BAR_CLASS)}
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      {children}
      <Textarea
        aria-label={label}
        autoFocus={isFocused}
        className="max-h-40 min-h-12 min-w-0 flex-1 rounded-xl py-3"
        enterKeyHint="send"
        maxLength={MAX_CHARACTERS}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            send();
          }
        }}
        placeholder={label}
        rows={1}
        value={text}
      />
      <Button
        aria-label={t("Send")}
        busy={isWaiting}
        className="size-12 shrink-0 rounded-xl"
        disabled={!canSend && !isWaiting}
        icon={<SendIcon />}
        size="icon"
        type="submit"
      />
    </form>
  );
}
