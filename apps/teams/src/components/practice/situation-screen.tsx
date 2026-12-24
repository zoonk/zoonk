"use client";

import { getCompanyPath } from "@/lib/company-paths";
import { getFirstName } from "@/lib/first-name";
import { type seeSituation } from "@zoonk/core/practice/list-practices";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSectionTitle } from "@zoonk/learn/_components/page";
import { SwitchSettingRow } from "@zoonk/learn/_components/setting-rows";
import { LearnLink } from "@zoonk/learn/learn-link";
import { TaskFrame, TaskMainButton, TaskMainLink } from "@zoonk/learn/shell/task-frame";
import { buttonVariants } from "@zoonk/ui/components/button";
import { SendIcon } from "@zoonk/ui/components/send-icon";
import { FlameIcon, LockIcon, MessageCircleOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";
import { startChatAction } from "./practice-actions";
import { PracticeButtons } from "./practice-buttons";
import { GoalMark, OtherPerson, QuietLine } from "./practice-parts";
import { usePracticeAction } from "./use-practice-action";

function Goal({ goal }: { goal: string }) {
  return (
    <li>
      <ListRow>
        <ListRowLeading>
          <GoalMark isDone={false} />
        </ListRowLeading>
        <ListRowContent>
          <ListRowTitle>{goal}</ListRowTitle>
        </ListRowContent>
      </ListRow>
    </li>
  );
}

function PracticeWithColleague({ href, isMain }: { href: string; isMain: boolean }) {
  const t = useExtracted();

  return isMain ? (
    <TaskMainLink href={href}>{t("With a colleague")}</TaskMainLink>
  ) : (
    <LearnLink
      className={buttonVariants({ className: "max-lg:flex-1", size: "xl", variant: "outline" })}
      href={href}
    >
      {t("With a colleague")}
    </LearnLink>
  );
}

/** Who it is, what happened and what can be offered: all a good answer needs. */
export function SituationScreen({
  company,
  situation: { canChat, goals, offer, person, story, title, whoAsked },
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
  const start = usePracticeAction();
  const name = getFirstName(person.name);
  const work = workId ? `?work=${workId}` : "";
  const withColleague = getCompanyPath(company, `/practice/${situationId}/colleague${work}`);

  return (
    <TaskFrame
      exitHref={getCompanyPath(company, "/practice")}
      footer={
        <PracticeButtons>
          <PracticeWithColleague href={withColleague} isMain={!canChat} />
          {canChat && (
            <TaskMainButton
              busy={start.isBusy}
              onClick={() =>
                start.run(() => startChatAction({ company, isHard, situationId, workId }))
              }
            >
              {t("Start chat")}
            </TaskMainButton>
          )}
        </PracticeButtons>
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
              <Goal goal={goal} key={goal} />
            ))}
          </ListGroup>
        </section>
      )}

      {canChat ? (
        <>
          <SwitchSettingRow
            checked={isHard}
            label={t("Start hard, with no hints")}
            leading={<FlameIcon aria-hidden="true" />}
            onCheckedChange={setIsHard}
          />
          <QuietLine icon={<LockIcon aria-hidden="true" />}>
            {t("Only you see this. {name} is an AI.", { name })}
          </QuietLine>
          {whoAsked && (
            <QuietLine icon={<SendIcon />}>
              {t("{name} asked to see one. You pick which", { name: getFirstName(whoAsked) })}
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
