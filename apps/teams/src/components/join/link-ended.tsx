import { StepPage } from "@/components/steps/step-page";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { DocumentLink } from "@zoonk/ui/patterns/links/pending-link";
import { useExtracted } from "next-intl";

/** `href` has its language in it already, so it's a plain link: the app's own would write the language twice. */
function LogIn({ href }: { href: string }) {
  const t = useExtracted();

  return (
    <BottomBar>
      <BottomBarActions>
        <EnterLink href={href} link={DocumentLink}>
          {t("Log in")}
        </EnterLink>
      </BottomBarActions>
    </BottomBar>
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
    <StepPage
      bar={loginHref && <LogIn href={loginHref} />}
      subtitle={t("Ask whoever sent it for a new one.")}
      title={t("This link ended")}
    />
  );
}

export function AlreadyIn({ loginHref }: { loginHref: string }) {
  const t = useExtracted();

  return (
    <StepPage
      bar={<LogIn href={loginHref} />}
      title={t({
        description:
          "Title for somebody who opens an invitation they used before. Under it, a button to log in.",
        message: "You’re in already",
      })}
    />
  );
}
