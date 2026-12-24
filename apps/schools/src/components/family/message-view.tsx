"use client";

import {
  type MessageAddress,
  askMessage,
  fetchVoice,
  sendAnswerFile,
} from "@/lib/message-requests";
import { showSchoolMoment } from "@/lib/school-clock";
import { getReportPath } from "@/lib/school-paths";
import { type answerMessage } from "@zoonk/core/schools/messages/answer-message";
import { type StoredFile } from "@zoonk/core/schools/messages/message-files";
import { type SeenMessage } from "@zoonk/core/schools/messages/see-message";
import { WORK_DOCUMENTS } from "@zoonk/core/schools/work/work-file-names";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { PageTitle } from "@zoonk/ui/components/page-top";
import { Spinner } from "@zoonk/ui/components/spinner";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import { getTextDirection } from "@zoonk/utils/text-direction";
import { CameraIcon, LanguagesIcon, PhoneIncomingIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { useLanguageName } from "../messages/use-language-name";
import { AnswerButtons } from "./answer-buttons";
import { MeetingTimes } from "./meeting-times";
import { ReadAloudButton } from "./read-aloud-button";
import { ReportLines } from "./report-lines";
import { type Said, SayMore } from "./say-more";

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
    <div className="flex flex-col items-start gap-3">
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
          className="bg-muted/60 rounded-2xl p-5 text-base wrap-anywhere whitespace-pre-wrap"
          dir={getTextDirection(original.language)}
          lang={original.language}
        >
          {original.words}
        </blockquote>
      )}
    </div>
  );
}

/** What the school does with their answer: it knows, it's calling right now, or somebody has to read it first. */
function AfterAnswer({ isCalling, message }: { isCalling: boolean; message: SeenMessage }) {
  const t = useExtracted();
  const { answer, calledBy, language, ours, state } = message;
  // Words alone may say that nobody knows where the child is, so nothing here says the school does.
  const isToRead = state === "asked" && answer?.choice === null;
  const known = isToRead ? t("Sent") : ours.thanks;

  return (
    <div
      className="ring-border flex items-center gap-4 rounded-2xl p-5 ring-1 ring-inset"
      dir={getTextDirection(language)}
      lang={language}
      role="status"
    >
      {isCalling ? (
        <PhoneIncomingIcon aria-hidden="true" className="text-warning size-7 shrink-0" />
      ) : (
        <DoneMark className="size-7 shrink-0" />
      )}
      <span className="flex flex-col gap-0.5">
        <span className="text-lg font-semibold">{isCalling ? ours.calling : known}</span>
        {isCalling && calledBy && <span className="text-base">{calledBy}</span>}
        {isToRead && answer?.words && (
          <span className="text-base wrap-anywhere">{answer.words}</span>
        )}
      </span>
    </div>
  );
}

function SendPaper({
  address,
  isDone,
  onSent,
}: {
  address: MessageAddress;
  isDone: boolean;
  onSent: (file: StoredFile) => void;
}) {
  const t = useExtracted();
  const [isSending, startSending] = useTransition();

  const pick = (file: File | undefined) =>
    file &&
    startSending(async () => {
      const { data: stored } = await safeAsync(() => sendAnswerFile(address, file));

      if (stored?.status === "ready") {
        onSent(stored.file);
      } else {
        showErrorToast(t("That file didn’t get through. Try again."));
      }
    });

  return (
    <label
      className={cn(
        buttonVariants({ size: "lg", variant: isDone ? "outline" : "default" }),
        "has-focus-visible:ring-ring/50 min-h-15 w-full cursor-pointer text-lg has-focus-visible:ring-[3px]",
      )}
    >
      {isSending ? <Spinner aria-hidden="true" /> : <CameraIcon aria-hidden="true" />}
      {isDone ? t("Send another") : t("Send a photo or a file")}
      <input
        accept={`${WORK_DOCUMENTS},image/*`}
        className="sr-only"
        disabled={isSending}
        onChange={({ target }) => {
          pick(target.files?.[0]);
          target.value = "";
        }}
        type="file"
      />
    </label>
  );
}

/** What each teacher wrote. Someone who proved who they are opens the rest. */
function TheirReport({ isLinked, message }: { isLinked: boolean; message: SeenMessage }) {
  const t = useExtracted();
  const { lines, reportOf, writtenIn } = message;

  return (
    <>
      <ReportLines lines={lines.map((line) => ({ ...line, language: writtenIn }))} />
      {reportOf && !isLinked && (
        <EnterLink className="self-start" href={getReportPath(reportOf)} size="lg">
          {t({ description: "[button] Opens a child's whole report.", message: "See it all" })}
        </EnterLink>
      )}
    </>
  );
}

/** The year is on the child's page alone, past the code for whoever came by a link. */
function TheirYear({ message, onOpen }: { message: SeenMessage; onOpen?: () => void }) {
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

/**
 * One message as its person reads it, answers it and hears it, in their own language. The same on the page a
 * link opens and on the family's own.
 */
export function MessageView({
  address,
  message,
  onAnswered,
  onOpen,
}: {
  address: MessageAddress;
  message: SeenMessage;
  onAnswered: () => Promise<unknown>;
  /** Goes past the one message, for whoever came by its link. */
  onOpen?: () => void;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const [busy, setBusy] = useState<string | null>(null);
  const [isAnswering, startAnswer] = useTransition();
  const { choices, kind, language, ours, state, title, words, writtenIn } = message;
  const chosen = message.answer?.choice ?? null;
  const isAnswered = message.answer !== null;
  const sent = showSchoolMoment({ at: message.sentAt, locale, timeZone: message.timeZone });
  const isOver = !message.mayAnswer || (kind === "absence" && state === "closed");

  const send = (said: Said & { file?: StoredFile | null }) => {
    setBusy(said.choice ?? "words");

    startAnswer(async () => {
      const { data: answer } = await safeAsync(() =>
        askMessage<typeof answerMessage>("answerMessage", address, said, crypto.randomUUID()),
      );

      // One that ended while the page was open says so there.
      if (answer?.status === "ready" || answer?.status === "linkEnded") {
        await safeAsync(onAnswered);
      } else {
        showErrorToast(t("That didn’t get through. Try again."));
      }

      setBusy(null);
    });
  };

  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-start gap-4">
        <div
          className="flex min-w-0 flex-1 flex-col gap-3"
          dir={getTextDirection(language)}
          lang={language}
        >
          <PageTitle variant="headline">{title}</PageTitle>
          {words && kind !== "report" && (
            <p
              className="text-xl leading-snug wrap-anywhere whitespace-pre-wrap"
              dir={getTextDirection(writtenIn)}
              lang={writtenIn}
            >
              {words}
            </p>
          )}
        </div>
        <ReadAloudButton
          fetchRecording={() => fetchVoice({ ...address, deliveryId: message.id })}
          language={writtenIn}
          lines={[
            title,
            ...message.lines.map(({ words: said }) => said),
            words,
            ...(isOver ? [] : choices.map(({ label }) => label)),
          ]}
        />
      </div>
      {kind === "report" && <TheirReport isLinked={Boolean(address.link)} message={message} />}
      {kind === "year" && <TheirYear message={message} onOpen={onOpen} />}
      <OriginalWords message={message} />
      {(isAnswered || state === "alarm") && (
        <AfterAnswer isCalling={state === "alarm"} message={message} />
      )}
      {!isOver && (
        <>
          {choices.length > 0 && (
            <AnswerButtons
              busy={isAnswering ? busy : null}
              choices={choices}
              chosen={chosen}
              language={writtenIn}
              onChoose={(choice) => send({ choice, voice: null, words: null })}
            />
          )}
          {kind === "file" && (
            <SendPaper
              address={{ ...address, deliveryId: message.id }}
              isDone={chosen === "file"}
              onSent={(file) => send({ choice: null, file, voice: null, words: null })}
            />
          )}
          {kind === "meeting" && <MeetingTimes address={address} />}
          {TAKES_WORDS.has(kind) && (
            <SayMore
              address={{ ...address, deliveryId: message.id }}
              busy={isAnswering && busy === "words"}
              choices={choices}
              language={language}
              onSend={send}
              placeholder={ours.write}
            />
          )}
        </>
      )}
      <p className="text-muted-foreground text-sm">
        {[message.sender, `${sent.day}, ${sent.time}`].filter(Boolean).join(" · ")}
      </p>
    </div>
  );
}
