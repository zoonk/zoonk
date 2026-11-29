"use client";

import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerProvider,
  MessageScrollerViewport,
  useMessageScroller,
} from "@zoonk/ui/components/message-scroller";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { ArrowDownIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect } from "react";

function QuestionScrollTarget({ questionId }: { questionId: string | null | undefined }) {
  const { scrollToMessage } = useMessageScroller();

  useEffect(() => {
    if (questionId) {
      scrollToMessage(questionId, { align: "start", behavior: "instant" });
    }
  }, [questionId, scrollToMessage]);

  return null;
}

/** The side edge of the ask sheet's header, thread and field, its ✕ included. */
export const THREAD_SIDE_CLASS = "px-4 sm:px-5";

const THREAD_INSET_CLASS = cn(THREAD_SIDE_CLASS, "py-6");

const SHORT_PANEL_CLASS =
  "[@container(max-height:10rem)]:py-3 [@container(max-height:10rem)]:**:data-[slot=empty-icon]:hidden";

/** Reads from the top, unlike the conversation, which opens at its latest message. */
export function ThreadPanel({ children }: { children: React.ReactNode }) {
  return (
    <div className="scroll-fade-b @container-size size-full min-h-0 scrollbar-thin scrollbar-gutter-stable overflow-y-auto overscroll-contain">
      <div className={cn(THREAD_INSET_CLASS, SHORT_PANEL_CLASS)}>{children}</div>
    </div>
  );
}

/**
 * A question just sent moves to the top and its answer comes in under it, never followed down, so
 * the learner reads it from its start. It opens on the latest question the same way.
 */
export function ThreadViewport({
  children,
  className,
  revealedQuestionId,
  ...props
}: React.ComponentProps<"div"> & { revealedQuestionId?: string | null }) {
  const t = useExtracted();

  return (
    <MessageScrollerProvider defaultScrollPosition="last-anchor" scrollPreviousItemPeek={0}>
      <QuestionScrollTarget questionId={revealedQuestionId} />
      <MessageScroller>
        {/* The scroller preserves message positions; native anchoring would apply a second scroll adjustment. */}
        <MessageScrollerViewport
          className={cn(THREAD_INSET_CLASS, "[overflow-anchor:none]", className)}
          {...props}
        >
          {children}
        </MessageScrollerViewport>
        <MessageScrollerButton aria-label={t("Scroll to latest")}>
          <ArrowDownIcon aria-hidden="true" />
        </MessageScrollerButton>
      </MessageScroller>
    </MessageScrollerProvider>
  );
}

export function ThreadViewportSkeleton() {
  const t = useExtracted();

  return (
    <ThreadViewport>
      <p className="sr-only" role="status">
        {t("Loading questions…")}
      </p>
      <div aria-hidden="true" className="flex flex-col gap-6">
        <div className="flex flex-col items-end gap-2">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-16 w-3/4 rounded-xl" />
        </div>
        <div className="flex flex-col gap-2">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-5/6" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      </div>
    </ThreadViewport>
  );
}
