"use client";

import { NEW_SCHOOL_PATH } from "@/lib/new-school-path";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getLoginPath } from "@zoonk/learner-web/lib/auth/login-href";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { type EnterLinkHostProps } from "@zoonk/ui/components/enter-button";
import { MapPinIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type ChosenSchool } from "./new-school";
import { StepPage } from "./step-page";

function toQuery(chosen: ChosenSchool): Record<string, string> {
  const { from, name } = chosen;

  if (from === "list") {
    return { name, school: chosen.id, ...(chosen.town && { town: chosen.town }) };
  }

  return from === "typed"
    ? {
        name,
        place: chosen.place,
        town: chosen.town,
        ...(chosen.isUniversity && { university: "1" }),
      }
    : { name, place: chosen.place };
}

/** The sign-in pages are another app, so it isn't one of this app's links. */
function LoginAnchor({ children, ...props }: EnterLinkHostProps) {
  return <a {...props}>{children}</a>;
}

/** What they chose, while they sign in and when they're back. Only their own press opens it. */
export function ReadyStep({
  chosen,
  onOpen,
  opening,
  signedIn,
}: {
  chosen: ChosenSchool;
  onOpen: (chosen: ChosenSchool) => void;
  opening: boolean;
  signedIn: boolean;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const country = new Intl.DisplayNames(locale, { type: "region" });

  const where =
    chosen.from === "list"
      ? chosen.town
      : [chosen.from === "typed" && chosen.town, country.of(chosen.place)]
          .filter(Boolean)
          .join(", ");

  const login = getLoginPath({
    locale,
    next: { pathname: NEW_SCHOOL_PATH, query: toQuery(chosen) },
  });

  return (
    <StepPage
      bar={
        <BottomBar>
          <BottomBarActions>
            {signedIn ? (
              <EnterButton busy={opening} onClick={() => onOpen(chosen)}>
                {chosen.from === "alone"
                  ? t("Continue")
                  : t({ description: "Starts a school's own space.", message: "Open my school" })}
              </EnterButton>
            ) : (
              <EnterLink href={login} link={LoginAnchor}>
                {t("Log in to continue")}
              </EnterLink>
            )}
          </BottomBarActions>
        </BottomBar>
      }
      title={chosen.name}
    >
      {where && (
        <p className="text-muted-foreground flex items-center gap-2 text-sm">
          <MapPinIcon aria-hidden="true" className="size-4 shrink-0" />
          {where}
        </p>
      )}
    </StepPage>
  );
}
