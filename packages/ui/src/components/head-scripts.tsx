"use client";

import { InlineScript } from "@zoonk/ui/components/inline-script";
import { HELD_PRESS_SCRIPT } from "@zoonk/ui/lib/held-press-script";
import { KEEP_TYPING_SCRIPT } from "@zoonk/ui/lib/kept-typing-script";
import { PENDING_LINK_SCRIPT } from "@zoonk/ui/patterns/links/pending-link";

/*
 * Scripts for the page's `<head>`, so they listen before anything paints. Client components, so a
 * page's RSC payload names each one instead of carrying its text again beside the HTML.
 */

export function HeldPressScript() {
  return <InlineScript script={HELD_PRESS_SCRIPT} />;
}

export function KeepTypingScript() {
  return <InlineScript script={KEEP_TYPING_SCRIPT} />;
}

/** So a link to another document, such as sign-in, shows it's on its way from the tap. */
export function PendingLinkScript() {
  return <InlineScript script={PENDING_LINK_SCRIPT} />;
}
