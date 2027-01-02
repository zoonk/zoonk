"use client";

import { getAnswerFilePath, getTalkPath } from "@/lib/family-paths";
import { showSchoolMoment } from "@/lib/school-clock";
import { type FamilyQuestion } from "@zoonk/core/schools/families/list-questions";
import { type SaidMessage } from "@zoonk/core/schools/messages/see-thread";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LearnLink } from "@zoonk/learn/learn-link";
import { Bubble, BubbleContent } from "@zoonk/ui/components/bubble";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { Message, MessageContent } from "@zoonk/ui/components/message";
import { cn } from "@zoonk/ui/lib/utils";
import { getTextDirection } from "@zoonk/utils/right-to-left";
import { CheckIcon, ClockIcon, LanguagesIcon, TriangleAlertIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { TheirFiles } from "./their-file";
import { useLanguageName } from "./use-language-name";

function When({
  at,
  children,
  language,
  timeZone,
}: React.PropsWithChildren<{ at: string; language?: React.ReactNode; timeZone: string }>) {
  const locale = useAppLocale();
  const { day, time } = showSchoolMoment({ at, locale, timeZone });

  return (
    <span
      className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-xs"
      data-slot="said-when"
    >
      {language}
      {`${day}, ${time}`}
      {children}
    </span>
  );
}

/** How far something this person sent got. */
function Reached({ said: { isOpened, state } }: { said: SaidMessage }) {
  const t = useExtracted();

  if (state === "unreached" || state === "stopped") {
    return (
      <span className="text-warning-text flex items-center gap-1.5">
        <TriangleAlertIcon aria-hidden="true" className="size-3.5" />
        {t({ description: "A message to a family reached nobody.", message: "Didn’t arrive" })}
      </span>
    );
  }

  if (state !== "sent") {
    return (
      <span className="flex items-center gap-1.5">
        <ClockIcon aria-hidden="true" className="size-3.5" />
        <span className="sr-only">{t("On its way")}</span>
      </span>
    );
  }

  return (
    <span className="flex items-center gap-1.5">
      {isOpened && <DoneMark className="size-3.5" />}
      {isOpened
        ? t({
            description: "[message-read] A family opened a message.",
            id: "messageRead",
            message: "Read",
          })
        : t({ description: "[sent-message] A message to a family arrived.", message: "Sent" })}
    </span>
  );
}

/** What the family answered, on the other side of what was asked. */
function Answered({
  said: { answer, answeredAt, choices, deliveryId, isMine },
  timeZone,
}: {
  said: SaidMessage;
  timeZone: string;
}) {
  const t = useExtracted();
  const picked = choices.find(({ key }) => key === answer?.choice)?.label;
  const papers = answer?.papers ?? [];
  const align = isMine ? "start" : "end";
  const variant = isMine ? "muted" : "default";

  if (!picked && papers.length === 0) {
    return null;
  }

  return (
    <Message align={align}>
      <MessageContent className="gap-1.5">
        {picked && (
          <Bubble align={align} variant={variant}>
            <BubbleContent className="flex items-start gap-2 text-base">
              {/* An answer somebody pressed, and not words they typed. */}
              <CheckIcon aria-hidden="true" className="mt-1 size-4 shrink-0" />
              {picked}
              <span className="sr-only">
                {t({
                  description:
                    "Said by a screen reader after the name of an answer somebody chose.",
                  message: "Picked",
                })}
              </span>
            </BubbleContent>
          </Bubble>
        )}
        {papers.length > 0 && (
          <Bubble align={align} variant={variant}>
            <BubbleContent className="text-base">
              <TheirFiles deliveryId={deliveryId} mayOpen={answer?.mayOpenPapers} papers={papers} />
            </BubbleContent>
          </Bubble>
        )}
        {answeredAt && <When at={answeredAt} timeZone={timeZone} />}
      </MessageContent>
    </Message>
  );
}

/** One thing somebody said, and what came back on the other side. */
export function Said({
  question,
  said,
  timeZone,
}: {
  /** While it waits for this family's answer, in their language. */
  question?: Pick<FamilyQuestion, "answer" | "language">;
  said: SaidMessage;
  timeZone: string;
}) {
  const t = useExtracted();
  const nameLanguage = useLanguageName();
  const [isOriginal, setIsOriginal] = useState(false);
  const { at, deliveryId, hasVoice, isMine, language, original } = said;
  const shown = isOriginal && original ? original : { language, words: said.words || said.title };
  const align = isMine ? "end" : "start";

  return (
    <div className="flex flex-col gap-3">
      <Message align={align}>
        <MessageContent className="gap-1.5">
          <Bubble align={align} variant={isMine ? "default" : "muted"}>
            <BubbleContent
              className="text-base whitespace-pre-wrap"
              dir={getTextDirection(shown.language)}
              lang={shown.language}
            >
              {shown.words}
            </BubbleContent>
          </Bubble>
          {hasVoice && (
            // oxlint-disable-next-line jsx-a11y/media-has-caption -- Their own voice, written beside it when it could be.
            <audio
              aria-label={t("Their voice")}
              className="max-w-72"
              controls
              preload="none"
              src={getAnswerFilePath(deliveryId, "said")}
            />
          )}
          <When
            at={at}
            language={
              original && (
                <Button
                  aria-pressed={isOriginal}
                  className="text-muted-foreground"
                  icon={<LanguagesIcon aria-hidden="true" />}
                  onClick={() => setIsOriginal(!isOriginal)}
                  size="xs"
                  variant="ghost"
                >
                  {nameLanguage(isOriginal ? language : original.language)}
                </Button>
              )
            }
            timeZone={timeZone}
          >
            {isMine && <Reached said={said} />}
          </When>
        </MessageContent>
      </Message>
      <Answered said={said} timeZone={timeZone} />
      {question && (
        <LearnLink
          className={cn(buttonVariants({ size: "lg", variant: "outline" }), "self-start")}
          href={getTalkPath(deliveryId)}
        >
          <span dir={getTextDirection(question.language)} lang={question.language}>
            {question.answer}
          </span>
        </LearnLink>
      )}
    </div>
  );
}
