"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { LearnLink } from "@zoonk/learn/learn-link";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useEndSession } from "../enter/adult-here";
import { StepPage, type StepSchool } from "../setup/step-page";

/** Whose account gets the children, when somebody is signed in here already. */
export function AccountHere({
  busy,
  isOther,
  name,
  onEnded,
  onJoin,
  school,
}: {
  busy: boolean;
  /** The school has this account as somebody else already, so the page opens without it. */
  isOther: boolean;
  name: string;
  onEnded: () => void;
  onJoin: () => void;
  school?: StepSchool;
}) {
  const t = useExtracted();
  const { end, isEnding } = useEndSession({ name, onEnded });

  if (isOther) {
    return (
      <StepPage
        bar={
          <BottomBar>
            <BottomBarActions
              secondary={
                <LearnLink
                  className={buttonVariants({ size: "xl", variant: "outline" })}
                  href="/today"
                >
                  {t("Stay logged in")}
                </LearnLink>
              }
            >
              <EnterButton busy={isEnding || busy} onClick={end}>
                {t("Log out and open it")}
              </EnterButton>
            </BottomBarActions>
          </BottomBar>
        }
        school={school}
        title={t("You’re already here as {name}", { name })}
      >
        <p className="text-lg">
          {t("This code opens another page. If it’s yours too, ask the school to join both.")}
        </p>
      </StepPage>
    );
  }

  return (
    <StepPage
      bar={
        <BottomBar>
          <BottomBarActions
            secondary={
              <Button busy={isEnding} disabled={busy} onClick={end} size="xl" variant="outline">
                {t("That’s not me")}
              </Button>
            }
          >
            <EnterButton busy={busy} disabled={isEnding} onClick={onJoin}>
              {t({
                description: "[pass-option] An answer to a question on the screen.",
                message: "Yes",
              })}
            </EnterButton>
          </BottomBarActions>
        </BottomBar>
      }
      school={school}
      title={t("Are you {name}?", { name })}
    />
  );
}
