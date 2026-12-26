import { StepPage } from "@/components/steps/step-page";
import { LearnerDocumentLink } from "@zoonk/learner-web/components/learner-document-link";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";

/** `href` has its language in it already: the app's own link would write it twice. */
function LogIn({ href }: { href: string }) {
  const t = useExtracted();

  return (
    <BottomBar>
      <BottomBarActions>
        <LearnerDocumentLink href={href}>{t("Log in")}</LearnerDocumentLink>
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
