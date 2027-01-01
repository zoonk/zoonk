"use client";

import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { buttonVariants } from "@zoonk/ui/components/button";
import { DocumentLink } from "@zoonk/ui/patterns/links/pending-link";
import { useExtracted } from "next-intl";
import { DoorPage } from "./door-page";

/**
 * `href` has its language in it already: the app's own link would write it twice. `isQuiet`: it isn't the way out of
 * what the page says.
 */
function LogIn({ href, isQuiet = false }: { href: string; isQuiet?: boolean }) {
  const t = useExtracted();

  return isQuiet ? (
    <DocumentLink className={buttonVariants({ size: "lg", variant: "outline" })} href={href}>
      {t("Log in")}
    </DocumentLink>
  ) : (
    <EnterLink href={href} link={DocumentLink} size="lg">
      {t("Log in")}
    </EnterLink>
  );
}

/** For a link that was stopped, ran out or never was: the same words for all of them. */
export function LinkEnded({
  loginHref,
}: {
  /** Left out where nobody has an account, such as an inspector. */
  loginHref?: string;
}) {
  const t = useExtracted();

  return (
    <DoorPage
      line={t("Ask whoever sent it for a new one.")}
      picture={getSticker("envelope")}
      title={t("This link ended")}
    >
      {loginHref && <LogIn href={loginHref} isQuiet />}
    </DoorPage>
  );
}

export function AlreadyIn({ loginHref }: { loginHref: string }) {
  const t = useExtracted();

  return (
    <DoorPage
      picture={getSticker("key")}
      title={t({
        description:
          "Title for somebody who opens an invitation they used before. Under it, a button to log in.",
        message: "You’re in already",
      })}
    >
      <LogIn href={loginHref} />
    </DoorPage>
  );
}
