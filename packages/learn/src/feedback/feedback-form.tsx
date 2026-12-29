"use client";

import { type FeedbackReportType, type FeedbackTopic } from "@zoonk/core/feedback/contract";
import { MAX_FEEDBACK_MESSAGE_LENGTH } from "@zoonk/core/feedback/feedback-fields";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { DrawerContent, DrawerFooter } from "@zoonk/ui/components/drawer";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@zoonk/ui/components/field";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { Textarea } from "@zoonk/ui/components/textarea";
import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { cn } from "@zoonk/ui/lib/utils";
import { parseFormField } from "@zoonk/utils/form";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { CheckIcon, PaperclipIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useActionState, useId, useState } from "react";
import { EnterButton } from "../_components/enter-button";
import { usePageVisit } from "../_utils/use-page-visit";
import { type ContentFeedbackContextValue, useContentFeedback } from "./feedback-context";
import { type FeedbackFormContext } from "./feedback-contract";
import { EmailField, useViewerEmail } from "./feedback-email";
import { FeedbackTopics, readFeedbackTopic, useTopicPlaceholder } from "./feedback-topics";

type FormStatus = "error" | "idle" | "success";

async function sendMessage({
  context,
  email,
  feedback,
  message,
}: {
  context: FeedbackFormContext;
  email: string;
  feedback: ContentFeedbackContextValue;
  message: string;
}): Promise<FormStatus> {
  const { adapters } = feedback;

  const sent = await adapters.sendMessage({
    context: { ...context, platform: adapters.platform, url: globalThis.location.pathname },
    email: email || undefined,
    message,
  });

  if (!sent) {
    return "error";
  }

  return "success";
}

/**
 * A message sent before the page hydrated goes with the words it had then, while the box keeps what
 * was typed after: only those words are left to send.
 */
function unsentPart({ current, sent }: { current: string; sent: string }): string {
  return current.startsWith(sent) ? current.slice(sent.length).trimStart() : current;
}

/** Leaving releases the form action, but only delivery can remove the submitted words. */
function useFeedbackDraft(initial = "") {
  const [draft, setDraft] = useState(initial);
  const [sending, setSending] = useState(false);
  const hydrated = useIsMounted();

  const track = async (request: Promise<FormStatus>, sent: FormDataEntryValue | null) => {
    setSending(true);

    try {
      const result = await request;

      if (result === "success" && typeof sent === "string") {
        setDraft((current) => unsentPart({ current, sent }));
      }

      return result;
    } finally {
      setSending(false);
    }
  };

  return { draft, empty: hydrated && draft.trim() === "", sending, setDraft, track };
}

/** What a report opens with already written, so they only press Send. */
function useReportWords(): Record<FeedbackReportType, string> {
  const t = useExtracted("feedback");

  return {
    birthYear: t({
      description:
        "Already written in the message to Zoonk's team when someone gave a wrong year of birth and can't publish their page.",
      message: "I gave the wrong birth year. Can you clear it?",
    }),
    saveFailure: t("I couldn’t save my answers."),
  };
}

type FeedbackFormLayout = "dialog" | "page";

/**
 * The form's main action, in the dialog and on the page alike. Enter presses it from anywhere but
 * the message, which keeps Enter for a new line, as every text area does.
 */
function SendButton({ busy, disabled, form }: { busy: boolean; disabled: boolean; form: string }) {
  const t = useExtracted("feedback");

  return (
    <EnterButton busy={busy} disabled={disabled} form={form} type="submit">
      {t("Send message")}
    </EnterButton>
  );
}

function ScreenAttached() {
  const t = useExtracted("feedback");

  return (
    <span className="flex items-center gap-2">
      <PaperclipIcon aria-hidden="true" className="size-3.5" />
      {t("This screen is attached")}
    </span>
  );
}

/**
 * On a page, `children` sit between the form and the bar, whose Send belongs to the form alone, and
 * the learner first picks what the message is, which the box's prompt follows.
 */
export function FeedbackForm({
  children,
  context,
  defaultEmail,
  defaultMessage,
  layout = "page",
  onSent,
}: {
  children?: React.ReactNode;
  context: FeedbackFormContext;
  defaultEmail?: string | null;
  /** What they already wrote somewhere else, theirs to finish. */
  defaultMessage?: string;
  layout?: FeedbackFormLayout;
  onSent?: () => void;
}) {
  const t = useExtracted("feedback");
  const feedback = useContentFeedback();
  const topics = layout === "page";
  const messageId = useId();
  const formId = useId();
  const viewerEmail = useViewerEmail({ defaultEmail, feedback });
  const [typedEmail, setTypedEmail] = useState("");
  const email = (viewerEmail ?? typedEmail).trim();
  const isSaveReport = context.reportType === "saveFailure";
  const [topic, setTopic] = useState<FeedbackTopic>("question");
  const placeholder = useTopicPlaceholder(topic);

  const reportWords = useReportWords();

  const { draft, empty, sending, setDraft, track } = useFeedbackDraft(
    context.reportType ? reportWords[context.reportType] : defaultMessage,
  );
  // The required field guards empty sends before hydration, while React queues a filled submit.
  const sendDisabled = viewerEmail === undefined || empty;

  const { visit, isCurrent } = usePageVisit();
  const [sentVisit, setSentVisit] = useState<number | null>(null);

  const [outcome, formAction, isPending] = useActionState<FormStatus, FormData>(
    async (_state, formData) => {
      setSentVisit(visit);
      const message = parseFormField(formData, "message") ?? "";

      if (!feedback || (!isSaveReport && !email) || !message) {
        return "error";
      }

      const sentContext = topics
        ? { ...context, topic: readFeedbackTopic(formData.get("topic")) }
        : context;

      const request = sendMessage({ context: sentContext, email, feedback, message });

      const result = await untilNavigation(track(request, formData.get("message"))).catch(
        () => "error" as const,
      );

      if (result === LEFT || !isCurrent(visit)) {
        return "idle";
      }

      if (result === "success") {
        onSent?.();
      }

      return result;
    },
    "idle",
  );

  const busy = sending || isPending;
  const status = sentVisit !== visit || busy ? "idle" : outcome;

  const form = (
    <form
      action={formAction}
      className="flex w-full flex-col gap-6"
      id={formId}
      onChange={() => setSentVisit(null)}
    >
      {topics && <FeedbackTopics onChange={setTopic} value={topic} />}

      <Field>
        <FieldContent>
          <FieldLabel className={cn(topics && "sr-only")} htmlFor={messageId}>
            {t("Message")}
          </FieldLabel>
          <Textarea
            // The box runs to the bar's end; its words still wrap at a width that reads well.
            className={cn(
              "field-sizing-fixed scroll-my-2",
              layout === "page" ? "h-32 lg:pe-[max(0.75rem,100%-42rem)]" : "h-28 sm:h-32",
            )}
            id={messageId}
            maxLength={MAX_FEEDBACK_MESSAGE_LENGTH}
            name="message"
            onChange={(event) => setDraft(event.target.value)}
            placeholder={placeholder}
            readOnly={busy && layout === "dialog"}
            required
            value={draft}
          />

          {context.contentId && (
            <FieldDescription>
              <ScreenAttached />
            </FieldDescription>
          )}

          {layout === "page" && (
            <div
              role="status"
              className={cn(
                "text-success-text -mb-4 text-sm font-medium",
                status === "error" && "sr-only",
              )}
            >
              <span className={cn("flex items-start gap-2", status !== "success" && "invisible")}>
                <CheckIcon aria-hidden="true" className="size-5 shrink-0" />
                {t("Message sent successfully! We’ll get back to you soon.")}
              </span>
            </div>
          )}

          {status === "error" && (
            <FieldError>
              {t("We couldn’t send your message. Try again, or email us at hello@zoonk.com.")}
            </FieldError>
          )}
        </FieldContent>
      </Field>

      {viewerEmail === null && (
        <EmailField onChange={setTypedEmail} required={!isSaveReport} value={typedEmail} />
      )}
    </form>
  );

  const send = <SendButton busy={busy} disabled={sendDisabled} form={formId} />;

  if (layout === "dialog") {
    return (
      <>
        <DrawerContent className="pt-2">
          {children}
          {form}
        </DrawerContent>
        <DrawerFooter>{send}</DrawerFooter>
      </>
    );
  }

  return (
    <>
      {form}
      {children}
      <BottomBar>
        <BottomBarActions>{send}</BottomBarActions>
      </BottomBar>
    </>
  );
}

/**
 * The kinds, the message's field and Send. A guest's form is taller by its email field, so what a page
 * shows under the form waits for the form.
 */
export function FeedbackFormSkeleton() {
  return (
    <>
      <Skeleton className="h-control w-72 rounded-lg" />

      <Skeleton className="h-32 w-full rounded-xl" />

      <BottomBar>
        <BottomBarActions>
          <Skeleton className="h-11 w-full rounded-md sm:w-36" />
        </BottomBarActions>
      </BottomBar>
    </>
  );
}
