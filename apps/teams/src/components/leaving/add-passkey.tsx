"use client";

import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { DocumentLink } from "@zoonk/ui/patterns/links/pending-link";
import { MAIN_URL } from "@zoonk/utils/url";
import { useExtracted } from "next-intl";

const PROFILE_URL = new URL("/profile", MAIN_URL).toString();

/** A passkey is their Zoonk account's, not this company's, so it's added there. */
export function AddPasskey() {
  const t = useExtracted();

  return (
    <EnterLink href={PROFILE_URL} link={DocumentLink} size="lg">
      {t({
        description:
          "A button. Opens somebody's Zoonk profile, where they add a passkey to log in with.",
        message: "Add a passkey",
      })}
    </EnterLink>
  );
}
