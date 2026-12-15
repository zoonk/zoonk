"use client";

import { ZoonkLogo } from "@zoonk/ui/components/zoonk-logo";

/**
 * Drawn on the server all the same; as a Client Component, a page's payload names it instead of
 * repeating its paths for the header, the phone menu and the footer. The app already loads its code.
 */
export function SiteLogo({ className }: { className?: string }) {
  return <ZoonkLogo className={className} />;
}
