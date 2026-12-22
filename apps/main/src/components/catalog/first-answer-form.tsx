"use client";

import { trackEvent } from "@zoonk/core/analytics/client";
import { ORIGIN_PARAM } from "@zoonk/learner-web/lib/lessons/lesson-origin";
import { useNumberKeys } from "@zoonk/ui/hooks/use-keyboard";
import { OPENS_PAGE_ATTRIBUTE } from "@zoonk/ui/lib/held-press-controls";
import { type ReactNode, useRef } from "react";

/**
 * A plain GET form, so an answer opens the player even before the page's scripts load. Once they
 * have, each option's number key presses it, as the keycap it shows says.
 */
export function FirstAnswerForm({
  action,
  children,
  count,
  label,
  lessonId,
  origin,
}: {
  action: string;
  children: ReactNode;
  count: number;
  label: string;
  lessonId: string;
  origin: string;
}) {
  const form = useRef<HTMLFormElement>(null);

  useNumberKeys({
    count,
    onPick: (index) => {
      form.current?.querySelectorAll<HTMLButtonElement>("button[type=submit]")[index]?.click();
    },
  });

  return (
    <form
      {...{ [OPENS_PAGE_ATTRIBUTE]: "" }}
      action={action}
      aria-label={label}
      method="get"
      ref={form}
      onSubmit={() => trackEvent({ name: "Hook Answered", properties: { lesson_id: lessonId } })}
    >
      <input name={ORIGIN_PARAM} type="hidden" value={origin} />
      {children}
    </form>
  );
}
