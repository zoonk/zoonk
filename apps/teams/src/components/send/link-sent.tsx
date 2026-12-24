import { useShare } from "@/components/people/use-share";
import { CompanyName } from "@/components/steps/company-name";
import { StepPage } from "@/components/steps/step-page";
import { getCompanyPath } from "@/lib/company-paths";
import { type MyCompany } from "@zoonk/core/teams/company/my-companies";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { LearnLink } from "@zoonk/learn/learn-link";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { CopyIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type Sending } from "./sending";

export type Made = { endsAt: Date; url: string };

/** Where whoever sent it sees how many are done. */
function getProgressPath({ what }: Sending): string {
  return what.kind === "training" ? `/courses/${what.trainingId}` : "/practice";
}

/** The message for the group, as whoever sends it would write it. */
function useMessage({ lessons, title }: Sending, url: string): string {
  const t = useExtracted();

  if (lessons && lessons.minutes > 0) {
    return t({
      description:
        "A message from whoever runs a small company to their team's group chat, already written. {title} is a course and {url} a link.",
      message:
        "Hi everyone! This one’s for us: {title}. It’s about {minutes} minutes, and you can stop and come back. {url}",
      values: { minutes: String(lessons.minutes), title, url },
    });
  }

  if (lessons) {
    return t({
      description:
        "A message from whoever runs a small company to their team's group chat, already written. {title} is a course and {url} a link.",
      message: "Hi everyone! This one’s for us: {title}. You can stop and come back. {url}",
      values: { title, url },
    });
  }

  return t({
    description:
      "A message from whoever runs a small company to their team's group chat, already written. {title} is a conversation to practice, such as “The sofa arrived torn”, and {url} a link.",
    message:
      "Hi everyone! Try this one: {title}. It’s a short chat, and only you see how yours went. {url}",
    values: { title, url },
  });
}

/** The message for the group chat, written, with the link in it. */
export function LinkSent({
  company,
  made,
  priceLine,
  sending,
}: {
  company: MyCompany;
  made: Made;
  priceLine: string | null;
  sending: Sending;
}) {
  const t = useExtracted();
  const formatDate = useFormatMomentDate();
  const words = useMessage(sending, made.url);
  const { copy, send } = useShare(words);

  return (
    <StepPage
      bar={
        <BottomBar>
          <BottomBarActions
            secondary={
              <Button
                icon={<CopyIcon aria-hidden="true" />}
                onClick={copy}
                size="xl"
                variant="outline"
              >
                {t("Copy")}
              </Button>
            }
          >
            <EnterButton onClick={send}>
              {t({
                description:
                  "[button] Opens a phone's own list of chats, to send a message that's already written.",
                message: "Send it to the group",
              })}
            </EnterButton>
          </BottomBarActions>
        </BottomBar>
      }
      end={
        <LearnLink
          className={buttonVariants({ variant: "ghost" })}
          href={getCompanyPath(company.address, getProgressPath(sending))}
        >
          {t("Done")}
        </LearnLink>
      }
      mark={<CompanyName {...company} />}
      title={sending.title}
    >
      <p className="bg-muted rounded-2xl p-5 leading-7 wrap-anywhere select-all">{words}</p>
      <div className="text-muted-foreground flex flex-col gap-2 text-sm">
        <p>
          {t("It works until {day}. Nobody gets in before you say yes.", {
            day: formatDate(made.endsAt, "sentence"),
          })}
        </p>
        {priceLine && <p>{priceLine}</p>}
      </div>
    </StepPage>
  );
}
