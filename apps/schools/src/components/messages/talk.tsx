"use client";

import { getAnswerFilePath } from "@/lib/family-paths";
import { openTalkAction, writeInTalkAction } from "@/lib/message-actions";
import { showSchoolMoment } from "@/lib/school-clock";
import { useChange } from "@/lib/use-change";
import { type SeenMessage } from "@zoonk/core/schools/messages/see-message";
import { type SaidMessage } from "@zoonk/core/schools/messages/see-thread";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Bubble, BubbleContent } from "@zoonk/ui/components/bubble";
import { Button } from "@zoonk/ui/components/button";
import { Message, MessageContent } from "@zoonk/ui/components/message";
import { SendIcon } from "@zoonk/ui/components/send-icon";
import { Textarea } from "@zoonk/ui/components/textarea";
import { getTextDirection } from "@zoonk/utils/text-direction";
import { ClockIcon, LanguagesIcon, TriangleAlertIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useState } from "react";
import { MessageView } from "../family/message-view";
import { useMessage } from "../family/use-message";
import { KeptNote } from "./kept-note";
import { TheirFiles } from "./their-file";
import { useLanguageName } from "./use-language-name";

const MAX_WORDS = 2000;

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
        : t({ description: "A message to a family arrived.", message: "Sent" })}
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
            <BubbleContent className="text-base">{picked}</BubbleContent>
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

function Said({ said, timeZone }: { said: SaidMessage; timeZone: string }) {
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
    </div>
  );
}

function Write({ deliveryId, to }: { deliveryId: string; to: string }) {
  const t = useExtracted();

  const { change, pending } = useChange({
    nobodyToTell: t("Nobody in this family gets messages now. The office can change that."),
  });

  const [words, setWords] = useState("");

  return (
    <form
      className="bg-background sticky bottom-0 flex items-end gap-2 py-4"
      onSubmit={(event) => {
        event.preventDefault();
        change(() => writeInTalkAction({ deliveryId, words }), { onDone: () => setWords("") });
      }}
    >
      <Textarea
        aria-label={t("Write to {name}", { name: to })}
        className="max-h-48 min-h-11 flex-1 py-2"
        maxLength={MAX_WORDS}
        onChange={(event) => setWords(event.target.value)}
        placeholder={t("Write to {name}", { name: to })}
        rows={1}
        value={words}
      />
      <Button
        aria-label={t("Send")}
        busy={pending}
        className="size-11"
        disabled={words.trim() === ""}
        size="icon-lg"
        type="submit"
      >
        <SendIcon />
      </Button>
    </form>
  );
}

/** A talk between a family and one of the staff. Reading it here is what marks it as read. */
export function Talk({
  canWrite,
  id,
  messages,
  other,
  timeZone,
}: {
  canWrite: boolean;
  id: string;
  messages: readonly SaidMessage[];
  /** What to call the other person. */
  other: string;
  timeZone: string;
}) {
  const unread = messages
    .filter(({ isMine, isOpened }) => !isMine && !isOpened)
    .map(({ deliveryId }) => deliveryId)
    .join(" ");

  useEffect(() => {
    const waiting = unread.split(" ").filter(Boolean);
    void Promise.all(waiting.map((deliveryId) => openTalkAction({ deliveryId })));
  }, [unread]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-1 flex-col gap-5">
        {messages.map((said) => (
          <Said key={said.id} said={said} timeZone={timeZone} />
        ))}
      </div>
      {canWrite && <Write deliveryId={id} to={other} />}
      <KeptNote />
    </div>
  );
}

/** A message of the school's that asks something, answered on the family's own page as on its link. */
export function OwnMessage({ message }: { message: SeenMessage }) {
  const deliveryId = message.id;
  const { opened, read } = useMessage({ deliveryId }, message);

  return opened.status === "ready" ? (
    <MessageView address={{ deliveryId }} isUnderName message={opened.message} onAnswered={read} />
  ) : null;
}
