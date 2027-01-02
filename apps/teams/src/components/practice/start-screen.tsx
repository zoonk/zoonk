"use client";

import { PracticeBubble, PracticeFace } from "@/components/look/practice-face";
import { MoreMenu } from "@/components/more-menu";
import { getCompanyPath } from "@/lib/company-paths";
import { getGivenPath } from "@/lib/learn-paths";
import { type seeSituation } from "@zoonk/core/practice/list-practices";
import { LearnLink } from "@zoonk/learn/learn-link";
import { TaskFrame, TaskMainButton, TaskMainLink } from "@zoonk/learn/shell/task-frame";
import { Button } from "@zoonk/ui/components/button";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { getFirstName } from "@zoonk/utils/first-name";
import { DramaIcon, EyeOffIcon, UsersRoundIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { startCallAction, startChatAction } from "./practice-actions";
import { usePracticeCosts } from "./practice-costs";
import { ON_STAGE, PracticeStage, STAGE_END, StageMiddle } from "./practice-stage";
import { usePracticeAction } from "./use-practice-action";
import { useStartCall } from "./use-start-call";

const FACE = "clamp(9rem, 25dvh, 13rem)";

/** A button of the two, and under it what it costs whoever pays. */
function WayRow({ children, cost }: { children: React.ReactNode; cost?: string }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1.5 text-center">
      {children}
      {cost && <span className="text-muted-foreground text-xs">{cost}</span>}
    </div>
  );
}

function Costs({
  children,
  currency,
}: {
  children: (costs: ReturnType<typeof usePracticeCosts>) => React.ReactNode;
  currency: string;
}) {
  return children(usePracticeCosts(currency));
}

function Ways({
  canCall,
  canChat,
  colleagueHref,
  costs,
  name,
  sent,
}: {
  canCall: boolean;
  canChat: boolean;
  colleagueHref: string;
  costs?: ReturnType<typeof usePracticeCosts>;
  name: string;
  sent: Parameters<typeof startChatAction>[0];
}) {
  const t = useExtracted();
  const call = useStartCall();
  const chat = usePracticeAction();
  const startChat = () => chat.run(() => startChatAction(sent));

  if (!canCall && !canChat) {
    return (
      <TaskMainLink className="w-full" href={colleagueHref}>
        {t("With a colleague")}
      </TaskMainLink>
    );
  }

  const write = t({
    description: "A button. Practices a conversation by writing, as in a chat.",
    message: "Write",
  });

  return (
    <>
      {canChat && (
        <WayRow cost={costs?.chat}>
          {canCall ? (
            <Button
              busy={chat.isBusy}
              className="bg-background h-11 w-full"
              onClick={startChat}
              size="xl"
              style={ON_STAGE}
              variant="outline"
            >
              {write}
            </Button>
          ) : (
            <TaskMainButton busy={chat.isBusy} className="w-full" onClick={startChat}>
              {write}
            </TaskMainButton>
          )}
        </WayRow>
      )}
      {canCall && (
        <WayRow cost={costs?.call}>
          <TaskMainButton
            asks="microphone"
            busy={call.isBusy}
            className="w-full"
            onClick={() => call.run(() => startCallAction(sent))}
          >
            {t({
              description:
                "[practice-call] A button. Starts a practice call with a made-up person.",
              message: "Call {name}",
              values: { name },
            })}
          </TaskMainButton>
        </WayRow>
      )}
    </>
  );
}

export function StartScreen({
  company,
  currency,
  pageHref,
  situation: { canCall, canChat, course, offer, person, says, starts, story },
  situationId,
  workId,
}: {
  company: string;
  /** Only for whoever runs training, who's told what each way costs. */
  currency: string | null;
  /** Of whoever leads people or writes: the practice's own page. */
  pageHref: string | null;
  situation: z.output<typeof seeSituation.output>;
  situationId: string;
  workId: string | null;
}) {
  const t = useExtracted();
  const name = getFirstName(person.name);
  const work = workId ? `?work=${workId}` : "";
  const colleagueHref = getCompanyPath(company, `/practice/${situationId}/colleague${work}`);
  const hasAi = canCall || canChat;

  const ways = {
    canCall,
    canChat,
    colleagueHref,
    name,
    sent: { company, isHard: false, situationId, workId },
  };

  return (
    <PracticeStage>
      <TaskFrame
        exitHref={
          course ? getGivenPath(company, course.givenId) : getCompanyPath(company, "/practice")
        }
        // Whoever closes it is back where they opened it, such as Home.
        exitToApp
        headerEnd={
          hasAi && (
            <MoreMenu>
              <DropdownMenuItem render={<LearnLink href={colleagueHref} />}>
                <DramaIcon aria-hidden="true" />
                {t("With a colleague")}
              </DropdownMenuItem>
              {pageHref && (
                <DropdownMenuItem render={<LearnLink href={pageHref} />}>
                  <UsersRoundIcon aria-hidden="true" />
                  {t({
                    description:
                      "In the menu of somebody to practice with, for whoever leads people: opens who tried it and giving it.",
                    message: "Who tried it",
                  })}
                </DropdownMenuItem>
              )}
            </MoreMenu>
          )
        }
      >
        <StageMiddle className="gap-6">
          <PracticeBubble className="text-lg sm:text-xl" style={ON_STAGE}>
            {says}
          </PracticeBubble>
          <PracticeFace mood={starts} person={person} size={FACE} />
          <div className="flex max-w-md flex-col items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{name}</h1>
            <p className="text-pretty">
              {story} {offer}
            </p>
            <p className="text-muted-foreground mt-1 flex items-center gap-2 text-sm">
              <EyeOffIcon aria-hidden="true" className="size-4 shrink-0" />
              {hasAi
                ? t("{name} is an AI. Only you see this.", { name })
                : t("Calls and chats are off here. Practice it with somebody beside you.")}
            </p>
          </div>
        </StageMiddle>
        <div
          className="bg-background sticky bottom-0 mx-auto flex w-full max-w-md items-start gap-2 pt-2 lg:my-auto"
          style={STAGE_END}
        >
          {currency ? (
            <Costs currency={currency}>{(costs) => <Ways {...ways} costs={costs} />}</Costs>
          ) : (
            <Ways {...ways} />
          )}
        </div>
      </TaskFrame>
    </PracticeStage>
  );
}
