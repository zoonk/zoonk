"use client";

import { getReportPath } from "@/lib/family-paths";
import { type MessageAddress, askMessage, fetchVoice } from "@/lib/message-requests";
import { showSchoolMoment } from "@/lib/school-clock";
import { type answerMessage } from "@zoonk/core/schools/messages/answer-message";
import { type StoredFile } from "@zoonk/core/schools/messages/message-files";
import { type SeenMessage } from "@zoonk/core/schools/messages/see-message";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { getTextDirection } from "@zoonk/utils/text-direction";
import { LanguagesIcon, PaperclipIcon, PhoneIncomingIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { useLanguageName } from "../messages/use-language-name";
import { AnswerButtons } from "./answer-buttons";
import { MeetingTimes } from "./meeting-times";
import { QuestionPanel, splitQuestion } from "./question-panel";
import { ReportLines } from "./report-lines";
import { type Said, SayMore } from "./say-more";
import { SendPapers } from "./send-papers";

/** What only says that something is there to read. */
const OPENS_THEIR_PAGE = new Set<SeenMessage["kind"]>(["report", "year"]);

/** Kinds that take words back. What only tells something, or books a time, has its own way to answer. */
const TAKES_WORDS = new Set<SeenMessage["kind"]>([
  "absence",
  "choice",
  "file",
  "readingAloud",
  "signature",
  "tells",
  "yesNo",
]);

/** The words as they were written, one tap from their translation. */
function OriginalWords({ message }: { message: SeenMessage }) {
  const t = useExtracted();
  const nameLanguage = useLanguageName();
  const [isShown, setIsShown] = useState(false);
  const { original, writtenIn } = message;

  // Nobody could translate it, so what's shown is already the sender's.
  if (!original) {
    return writtenIn === message.language ? null : (
      <p className="text-muted-foreground flex items-center gap-2 text-sm">
        <LanguagesIcon aria-hidden="true" className="size-4" />
        {nameLanguage(writtenIn)}
      </p>
    );
  }

  return (
    <div className="contents">
      <Button
        aria-expanded={isShown}
        edge="start"
        icon={<LanguagesIcon aria-hidden="true" />}
        onClick={() => setIsShown(!isShown)}
        size="lg"
        variant="ghost"
      >
        <span className="sr-only">{t("As it was written")}</span>
        {nameLanguage(original.language)}
      </Button>
      {isShown && (
        <blockquote
          className="bg-muted/60 text-foreground w-full rounded-xl p-5 text-base wrap-anywhere whitespace-pre-wrap"
          dir={getTextDirection(original.language)}
          lang={original.language}
        >
          {original.words}
        </blockquote>
      )}
    </div>
  );
}

/** When it was sent, where nothing around it says so, and the words as they were written. */
function AboutIt({ isUnderName, message }: { isUnderName: boolean; message: SeenMessage }) {
  const { sentAt, timeZone } = message;
  const { day, time } = showSchoolMoment({ at: sentAt, locale: useAppLocale(), timeZone });

  return (
    <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm empty:hidden">
      {!isUnderName && <span>{`${day}, ${time}`}</span>}
      <OriginalWords message={message} />
    </div>
  );
}

/** What the school does with their answer: it knows, it's looking for their child, or somebody has to read it first. */
function AfterAnswer({ isAlarm, message }: { isAlarm: boolean; message: SeenMessage }) {
  const { answer, calledBy, kind, language, ours, state } = message;

  // A time they took is what says so for a meeting.
  if ((answer === null && !isAlarm) || kind === "meeting") {
    return null;
  }

  // Words alone may say that nobody knows where the child is, so nothing here says the school does.
  const isToRead = state === "toRead";
  const known = isToRead ? ours.sent : ours.thanks;
  const alarm = calledBy ? ours.calling : ours.waitForCall;

  return (
    <div
      className="flex items-start gap-3"
      dir={getTextDirection(language)}
      lang={language}
      role="status"
    >
      {isAlarm ? (
        <PhoneIncomingIcon aria-hidden="true" className="size-7 shrink-0" />
      ) : (
        <DoneMark className="size-7 shrink-0" />
      )}
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-xl font-semibold tracking-tight">{isAlarm ? alarm : known}</span>
        {isAlarm && calledBy && <span className="text-lg">{calledBy}</span>}
        {isToRead && answer?.words && <span className="text-lg wrap-anywhere">{answer.words}</span>}
        {answer && answer.papers.length > 0 && (
          <span className="flex items-center gap-2 text-base">
            <PaperclipIcon aria-hidden="true" className="size-4" />
            {answer.papers.length}
          </span>
        )}
      </span>
    </div>
  );
}

/** What else the same person asked, once this is answered. On a phone it's further down than anybody looks. */
function NextQuestion({ href }: { href: string | undefined }) {
  const t = useExtracted();

  if (!href) {
    return null;
  }

  return (
    <EnterLink className="self-start" href={href} size="lg">
      {t({
        description:
          "[from-school] On a button, under a question a family just answered: opens the other one they were asked.",
        id: "nextFromSchool",
        message: "Next question",
      })}
    </EnterLink>
  );
}

/** All of it is on the child's own page, past the code for whoever came by a link. */
function OpenTheirPage({ message, onOpen }: { message: SeenMessage; onOpen?: () => void }) {
  const { language, ours, reportOf } = message;

  const label = (
    <span dir={getTextDirection(language)} lang={language}>
      {ours.open}
    </span>
  );

  if (onOpen) {
    return (
      <EnterButton className="self-start" onClick={onOpen} size="lg">
        {label}
      </EnterButton>
    );
  }

  return (
    reportOf && (
      <EnterLink className="self-start" href={getReportPath(reportOf)} size="lg">
        {label}
      </EnterLink>
    )
  );
}

/** A child nobody can find, a question about one who isn't there, or any other. */
function findGround({ isOver, message: { answer, kind, state } }: Shown) {
  if (state === "alarm") {
    return "alarm";
  }

  return kind === "absence" && answer === null && !isOver ? "needed" : "asks";
}

type Shown = { isOver: boolean; message: SeenMessage };

/** The answers to press, the papers to send or the times to pick, by what's asked. */
function WaysToAnswer({
  address,
  busy,
  message,
  nextHref,
  onChoose,
  onSent,
}: {
  address: MessageAddress;
  busy: string | null;
  message: SeenMessage;
  nextHref: string | undefined;
  onChoose: (choice: string) => void;
  onSent: React.ComponentProps<typeof SendPapers>["onSent"];
}) {
  const { answer, choices, id, kind, writtenIn } = message;

  return (
    <div className="flex max-w-xl flex-col gap-3 empty:hidden">
      {choices.length > 0 && (
        <AnswerButtons
          busy={busy}
          choices={choices}
          chosen={answer?.choice ?? null}
          language={writtenIn}
          onChoose={onChoose}
        />
      )}
      <SendPapers address={{ ...address, deliveryId: id }} message={message} onSent={onSent} />
      {kind === "meeting" && (
        <MeetingTimes address={address}>
          <NextQuestion href={nextHref} />
        </MeetingTimes>
      )}
    </div>
  );
}

/**
 * One message as its person reads it, answers it and hears it, in their own language. The same on the page a
 * link opens and on the family's own.
 */
export function MessageView({
  address,
  isUnderName = false,
  message,
  nextHref,
  onAnswered,
  onOpen,
}: {
  address: MessageAddress;
  /** The page is already headed by whoever sent it, over what the two of them said with its days. */
  isUnderName?: boolean;
  message: SeenMessage;
  /** What else they asked and nobody answered yet, a press away once this is. */
  nextHref?: string;
  onAnswered: () => Promise<unknown>;
  /** Goes past the one message, for whoever came by its link. */
  onOpen?: () => void;
}) {
  const t = useExtracted();
  const [busy, setBusy] = useState<string | null>(null);
  const [isAnswering, startAnswer] = useTransition();
  const { choices, kind, language, ours, state, title, words, writtenIn } = message;
  const isAnswered = message.answer !== null && kind !== "meeting";
  const isOver = !message.mayAnswer || (kind === "absence" && state === "closed");

  /** Whether the school has it. */
  const save = async (said: Said & { file?: StoredFile }): Promise<boolean> => {
    const { data: answer } = await safeAsync(() =>
      askMessage<typeof answerMessage>("answerMessage", address, said, crypto.randomUUID()),
    );

    // One that ended while the page was open says so there.
    if (answer?.status === "ready" || answer?.status === "linkEnded") {
      await safeAsync(onAnswered);
      return true;
    }

    showErrorToast(t("That didn’t get through. Try again."));
    return false;
  };

  const send = (said: Said) => {
    setBusy(said.choice ?? "words");

    startAnswer(async () => {
      await save(said);
      setBusy(null);
    });
  };

  const isAlarm = state === "alarm";
  const { more, question } = splitQuestion({ kind, title, words: kind === "report" ? "" : words });

  return (
    <div className="flex flex-col gap-6">
      <QuestionPanel
        asker={isUnderName ? undefined : (message.sender ?? message.school.name)}
        fetchRecording={() => fetchVoice({ ...address, deliveryId: message.id })}
        from={
          message.sender && message.senderId ? { id: message.senderId, name: message.sender } : null
        }
        ground={findGround({ isOver, message })}
        heading="h1"
        heard={[
          ...message.lines.map(({ words: said }) => said),
          ...(isOver ? [] : choices.map(({ label }) => label)),
        ]}
        language={question === title ? language : writtenIn}
        more={more}
        question={question}
        school={message.school}
        writtenIn={writtenIn}
      >
        {message.lines.length > 0 && (
          <ReportLines lines={message.lines.map((line) => ({ ...line, language: writtenIn }))} />
        )}
        {OPENS_THEIR_PAGE.has(kind) && <OpenTheirPage message={message} onOpen={onOpen} />}
        <AfterAnswer isAlarm={isAlarm} message={message} />
        {isAnswered && <NextQuestion href={nextHref} />}
        {!isOver && (
          <WaysToAnswer
            address={address}
            busy={isAnswering ? busy : null}
            message={message}
            nextHref={nextHref}
            onChoose={(choice) => send({ choice, voice: null, words: null })}
            onSent={save}
          />
        )}
      </QuestionPanel>
      {!isOver && TAKES_WORDS.has(kind) && (
        <SayMore
          address={{ ...address, deliveryId: message.id }}
          busy={isAnswering && busy === "words"}
          choices={choices}
          language={language}
          onSend={send}
          placeholder={ours.write}
        />
      )}
      <AboutIt isUnderName={isUnderName} message={message} />
    </div>
  );
}
