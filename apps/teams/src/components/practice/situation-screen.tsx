"use client";

import { getCompanyPath } from "@/lib/company-paths";
import { getGivenPath } from "@/lib/learn-paths";
import { type seeSituation } from "@zoonk/core/practice/list-practices";
import { Eyebrow } from "@zoonk/learn/_components/eyebrow";
import {
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { SwitchSettingRow } from "@zoonk/learn/_components/setting-rows";
import { TaskActions } from "@zoonk/learn/_components/task-layout";
import { LearnLink } from "@zoonk/learn/learn-link";
import { TaskFrame, TaskMainButton, TaskMainLink } from "@zoonk/learn/shell/task-frame";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { SendIcon } from "@zoonk/ui/components/send-icon";
import { getFirstName } from "@zoonk/utils/first-name";
import { EyeOffIcon, FlameIcon, MessageCircleOffIcon, UsersIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";
import { startCallAction, startChatAction } from "./practice-actions";
import { Goals, OtherPerson, QuietLine } from "./practice-parts";
import { usePracticeAction } from "./use-practice-action";
import { useStartCall } from "./use-start-call";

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
    <TaskActions>
      {canCall && canChat ? (
        <Button busy={chat.isBusy} onClick={startChat} variant="outline">
          {t("By chat")}
        </Button>
      ) : (
        <LearnLink className={buttonVariants({ variant: "outline" })} href={colleagueHref}>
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
    </TaskActions>
  );
}

export function SituationScreen({
  company,
  situation: { canCall, canChat, course, goals, offer, person, story, title, whoAsked },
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
      exitHref={
        course ? getGivenPath(company, course.givenId) : getCompanyPath(company, "/practice")
      }
      // Whoever closes it is back where they opened it, such as Today.
      exitToApp
      footer={
        <StartBar
          canCall={canCall}
          canChat={canChat}
          colleagueHref={withColleague}
          sent={{ company, isHard, situationId, workId }}
        />
      }
      headerTitle={
        course?.title ??
        t({
          description:
            "[noun] The page of calls and chats somebody practices before the real ones.",
          message: "Practice",
        })
      }
    >
      {course && course.lessonsLeft > 0 && (
        <Eyebrow>
          {t({
            description:
              "Over a conversation somebody practices at the start of a course, to see what they need before its lessons.",
            message: "{count, plural, one {Before the lesson} other {Before the # lessons}}",
            values: { count: course.lessonsLeft },
          })}
        </Eyebrow>
      )}
      <h1 className="text-title text-balance">{title}</h1>
      <OtherPerson name={person.name} relation={person.relation} />
      <p className="text-reading leading-relaxed">
        {story} {offer}
      </p>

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
          <QuietLine icon={<EyeOffIcon aria-hidden="true" />}>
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
      {/* Last, so turning them off moves nothing somebody could be pressing. */}
      {!isHard && <Goals goals={goals.map((goal) => ({ goal }))} />}
    </TaskFrame>
  );
}
