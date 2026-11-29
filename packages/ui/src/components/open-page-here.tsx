"use client";

import { InlineScript } from "@zoonk/ui/components/inline-script";
import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { OPEN_PAGE_HERE_SCRIPT } from "@zoonk/ui/lib/open-page-here-script";

/**
 * Opens a server-rendered page at the element it's placed in, before the browser first paints it,
 * so its caller skips its own first scroll when hydrating. Renders nothing in a client render, where
 * a script never runs and the caller places the page itself.
 */
export function OpenPageHere() {
  const mounted = useIsMounted();

  if (mounted) {
    return null;
  }

  return <InlineScript script={OPEN_PAGE_HERE_SCRIPT} />;
}
