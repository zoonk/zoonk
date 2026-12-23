import { CurrentPageLoginLink } from "@zoonk/learner-web/components/current-page-login-link";
import { getExtracted } from "next-intl/server";
import { FloatingStartLink, ShownWhenStartAway } from "./page-start";

/**
 * "Log in" ends the bar on every public page. On a laptop the start button sits before it and,
 * on a page with a start control of its own, shows once that has scrolled away, so the action is
 * never on screen twice; a phone has it pinned at its foot instead.
 */
export async function PublicVisitorActions({
  hideStart = false,
  ownStart = false,
}: {
  hideStart?: boolean;
  ownStart?: boolean;
}) {
  const t = await getExtracted();

  const startLink = (
    <FloatingStartLink className="st-top-start">{t("Build my plan")}</FloatingStartLink>
  );

  return (
    <>
      {!hideStart &&
        (ownStart ? (
          <ShownWhenStartAway className="hidden lg:block">{startLink}</ShownWhenStartAway>
        ) : (
          <span className="hidden lg:contents">{startLink}</span>
        ))}

      <CurrentPageLoginLink className="st-login">{t("Log in")}</CurrentPageLoginLink>
    </>
  );
}
