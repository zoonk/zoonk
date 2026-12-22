import { Link } from "@zoonk/learner-web/i18n/navigation";
import { type ReactNode } from "react";

export const DISCLOSURE_LINK_CLASS = "text-foreground hit-area relative font-medium soft-link";

/** Where "Ask us" and "Write to us" lead on a public page: Help's form, never an email address. */
export function renderHelpLink(chunks: ReactNode) {
  return (
    <Link className={DISCLOSURE_LINK_CLASS} href="/support">
      {chunks}
    </Link>
  );
}
