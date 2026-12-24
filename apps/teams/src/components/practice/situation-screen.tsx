"use client";

import { getCompanyPath } from "@/lib/company-paths";
import { getFirstName } from "@/lib/first-name";
import { type seeSituation } from "@zoonk/core/practice/list-practices";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSectionTitle } from "@zoonk/learn/_components/page";
import { SwitchSettingRow } from "@zoonk/learn/_components/setting-rows";
import { LearnLink } from "@zoonk/learn/learn-link";
import { TaskFrame, TaskMainButton, TaskMainLink } from "@zoonk/learn/shell/task-frame";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { SendIcon } from "@zoonk/ui/components/send-icon";
import { FlameIcon, LockIcon, MessageCircleOffIcon, UsersIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";
import { startCallAction, startChatAction } from "./practice-actions";
import { PracticeButtons } from "./practice-buttons";
import { GoalRow, OtherPerson, QuietLine } from "./practice-parts";
import { usePracticeAction } from "./use-practice-action";
import { useStartCall } from "./use-start-call";

/** Side by side: talking, writing, and doing it with somebody. The first that can be done here is the main one. */
function StartBar({
  canCall,
  canChat,
  colleagueHref,
  sent,
}: {
  canCall: boolean;
  canChat: boolean;
  colleagueHref: string;
  sent: Parameters<typeof startChatAction>[0];
}) {
  const t = useExtracted();
  const call = useStartCall();
  const chat = usePracticeAction();
  const startChat = () => chat.run(() => startChatAction(sent));

  if (!canCall && !canChat) {
    return <TaskMainLink href={colleagueHref}>{t("With a colleague")}</TaskMainLink>;
  }

  return (
    <PracticeButtons>
      {canCall && canChat ? (
        <Button
          busy={chat.isBusy}
          className="max-lg:flex-1"
          onClick={startChat}
          size="xl"
          variant="outline"
        >
          {t("By chat")}
        </Button>
      ) : (
        <LearnLink
          className={buttonVariants({ className: "max-lg:flex-1", size: "xl", variant: "outline" })}
          href={colleagueHref}
        >
          {t("With a colleague")}
        </LearnLink>
      )}
      {canCall ? (
        <TaskMainButton
          asks="microphone"
          busy={call.isBusy}
          onClick={() => call.run(() => startCallAction(sent))}
        >
          {t("Start call")}
        </TaskMainButton>
      ) : (
        <TaskMainButton busy={chat.isBusy} onClick={startChat}>
          {t("Start chat")}
        </TaskMainButton>
      )}
    </PracticeButtons>
  );
}

/** Who it is, what happened and what can be offered: all a good answer needs. */
export function SituationScreen({
  company,
  situation: { canCall, canChat, goals, offer, person, story, title, whoAsked },
  situationId,
  workId,
}: {
  company: string;
  situation: z.output<typeof seeSituation.output>;
  situationId: string;
  workId: string | null;
}) {
  const t = useExtracted();
  const [isHard, setIsHard] = useState(false);
  const name = getFirstName(person.name);
  const work = workId ? `?work=${workId}` : "";
  const withColleague = getCompanyPath(company, `/practice/${situationId}/colleague${work}`);

  return (
    <TaskFrame
      exitHref={getCompanyPath(company, "/practice")}
      footer={
        <StartBar
          canCall={canCall}
          canChat={canChat}
          colleagueHref={withColleague}
          sent={{ company, isHard, situationId, workId }}
        />
      }
      headerTitle={t({
        description: "The page of calls and chats somebody practices before the real ones.",
        message: "Practice",
      })}
    >
      <h1 className="text-title text-balance">{title}</h1>
      <OtherPerson name={person.name} relation={person.relation} />
      <p className="text-reading leading-relaxed">
        {story} {offer}
      </p>

      {!isHard && (
        <section className="flex flex-col gap-1">
          <PageSectionTitle>{t("What good looks like")}</PageSectionTitle>
          <ListGroup as="ul">
            {goals.map((goal) => (
              <GoalRow goal={goal} key={goal} />
            ))}
          </ListGroup>
        </section>
      )}

      {canCall || canChat ? (
        <>
          {canCall && canChat && (
            <ListRowLink href={withColleague}>
              <ListRowIcon>
                <UsersIcon />
              </ListRowIcon>
              <ListRowContent>
                <ListRowTitle>{t("With a colleague")}</ListRowTitle>
              </ListRowContent>
            </ListRowLink>
          )}
          <SwitchSettingRow
            checked={isHard}
            label={t({
              description:
                "A switch before a practice: the other person is angrier from the start.",
              message: "Start hard, with no hints",
            })}
            leading={<FlameIcon aria-hidden="true" />}
            onCheckedChange={setIsHard}
          />
          <QuietLine icon={<LockIcon aria-hidden="true" />}>
            {canCall
              ? t("Only you hear this. {name} is an AI.", { name })
              : t("Only you see this. {name} is an AI.", { name })}
          </QuietLine>
          {whoAsked && (
            <QuietLine icon={<SendIcon />}>
              {t({
                description:
                  "Before a practice. {name} is the colleague who asked to be shown one.",
                message: "{name} asked to see one. You pick which",
                values: { name: getFirstName(whoAsked) },
              })}
            </QuietLine>
          )}
        </>
      ) : (
        <QuietLine icon={<MessageCircleOffIcon aria-hidden="true" />}>
          {t("Chats are off here. You can still practice together")}
        </QuietLine>
      )}
    </TaskFrame>
  );
}
