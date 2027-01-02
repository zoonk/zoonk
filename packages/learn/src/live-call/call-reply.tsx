"use client";

import { Button } from "@zoonk/ui/components/button";
import { Input } from "@zoonk/ui/components/input";
import { useMessageScroller } from "@zoonk/ui/components/message-scroller";
import { SendIcon } from "@zoonk/ui/components/send-icon";
import { useExtracted } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { type LiveCall } from "./use-live-call";

/**
 * It takes focus only in a call made by typing: otherwise speaking comes first, and a phone's
 * keyboard would cover the call.
 */
export function TypedReply({ call }: { call: LiveCall }) {
  const t = useExtracted();
  const [text, setText] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const { scrollToEnd } = useMessageScroller();
  const canSend = call.phase === "connecting" || call.phase === "live";
  const typedCall = call.micBlocked;

  useEffect(() => {
    if (typedCall && document.activeElement === document.body) {
      field.current?.focus();
    }
  }, [typedCall]);

  const send = () => {
    const trimmed = text.trim();

    if (trimmed) {
      call.sendText(trimmed);
      setText("");
    }
  };

  return (
    <form
      className="flex gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      <Input
        aria-label={t("Type your reply")}
        // The learner's keyboard may speak another language, whose corrections rewrite right words.
        autoCorrect="off"
        dir="auto"
        disabled={!canSend}
        onChange={(event) => {
          setText(event.target.value);
          call.onTyping();
        }}
        // A phone's keyboard shrinks the view: the newest line stays in sight above it.
        onFocus={() => scrollToEnd({ behavior: "instant" })}
        placeholder={t("Or type your reply")}
        ref={field}
        spellCheck={false}
        value={text}
      />
      <Button
        className="size-11"
        data-slot="composer-send"
        disabled={!canSend || !text.trim()}
        focusableWhenDisabled
        size="icon"
        type="submit"
      >
        <SendIcon aria-hidden="true" />
        <span className="sr-only">{t("Send")}</span>
      </Button>
    </form>
  );
}
