import { CompanyName } from "@/components/steps/company-name";
import { StepPage } from "@/components/steps/step-page";
import { getCompanyPath } from "@/lib/company-paths";
import { type MyCompany } from "@zoonk/core/teams/company/my-companies";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { CopyIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useShare } from "./use-share";

/** A link somebody made to bring people in, until its day. */
export type MadeLink = { endsAt: Date; url: string };

/** The message is written, with a link in it: they only pick the chat. */
export function MessageReady({
  backTo,
  children,
  company,
  send: sendLabel,
  title,
  words,
}: {
  /** Where "Done" goes, after the company's address. */
  backTo?: string;
  children: React.ReactNode;
  company: MyCompany;
  /** What the button that sends it says. */
  send: string;
  title: string;
  words: string;
}) {
  const t = useExtracted();
  const { copy, send } = useShare(words);

  return (
    <StepPage
      bar={
        <BottomBar>
          <BottomBarActions
            secondary={
              <Button icon={<CopyIcon aria-hidden="true" />} onClick={copy} variant="outline">
                {t("Copy")}
              </Button>
            }
          >
            <EnterButton onClick={send}>{sendLabel}</EnterButton>
          </BottomBarActions>
        </BottomBar>
      }
      end={{
        href: getCompanyPath(company.address, backTo),
        label: t({ description: "[button] Leaves a finished screen.", message: "Done" }),
      }}
      mark={<CompanyName {...company} />}
      title={title}
    >
      {children}
    </StepPage>
  );
}
