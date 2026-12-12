"use client";

import { preloadToday } from "@/app/[lang]/(app)/(learn)/today/today-client-code";
import { preloadLessonPlayer } from "@/app/[lang]/explain/[goalId]/lesson-player-code";
import { Link, useRouter } from "@/i18n/navigation";
import { ensureGuestSession } from "@/lib/guest/ensure-guest-session";
import { getLessonWritingHref } from "@/lib/lessons/lesson-writing-href";
import { askToWriteLesson } from "@/lib/lessons/lesson-writing-request";
import { answerHere, openingAsGuest } from "@/lib/session/tap-answer";
import { cn } from "@zoonk/ui/lib/utils";
import { useLinkStatus } from "next/link";
import { type ComponentProps, useEffect, useRef, useState, useTransition } from "react";

const LESSON_PATH = /^\/learn\/(?<lessonId>[\da-f-]{36})$/u;

/** Next marks a link pending for every navigation, and a prefetched page takes up to ~300 ms on a slow phone. */
const PENDING_MARK_DELAY_MS = 400;

/** `data-busy` from the tap, for a link drawn with `BusyContent`; `data-link-pending` once late, for a tab's look. */
function LinkPendingMark() {
  const { pending } = useLinkStatus();
  const [late, setLate] = useState(false);

  useEffect(() => {
    if (!pending) {
      return;
    }

    const timer = setTimeout(() => setLate(true), PENDING_MARK_DELAY_MS);

    return () => {
      clearTimeout(timer);
      setLate(false);
    };
  }, [pending]);

  return pending ? <span data-busy="" data-link-pending={late ? "" : undefined} hidden /> : null;
}

/** Only lessons not known to be written ask for writing before navigation; prefetches only read. */
export function LearningLink({
  busy = false,
  children,
  className,
  lessonWritten = false,
  onNavigate,
  ...props
}: ComponentProps<typeof Link> & { busy?: boolean; lessonWritten?: boolean }) {
  const router = useRouter();
  const opening = useRef(false);
  const [requesting, setRequesting] = useState(false);
  const [navigating, startTransition] = useTransition();
  const pending = busy || requesting || navigating;

  const { href, prefetch } = props;

  useEffect(() => {
    if (prefetch === false) {
      return;
    }

    if (lessonWritten) {
      preloadLessonPlayer();
    } else if (href === "/today" && !location.pathname.endsWith("/today")) {
      preloadToday();
      router.prefetch(href, { kind: prefetch === "auto" ? "auto" : "full" });
    }
  }, [href, lessonWritten, prefetch, router]);

  async function openLesson(lessonId: string) {
    const signIn = ensureGuestSession();

    try {
      const asked = await answerHere(askToWriteLesson(lessonId), openingAsGuest(signIn));

      if (typeof asked === "object") {
        startTransition(() =>
          router.push(getLessonWritingHref({ answer: asked.answer, lessonId })),
        );
      }
    } finally {
      opening.current = false;
      setRequesting(false);
    }
  }

  return (
    <Link
      {...props}
      aria-busy={pending || undefined}
      className={cn("group/busy", className, "aria-busy:cursor-progress")}
      onNavigate={(event) => {
        const cancellation = { prevented: false };

        onNavigate?.({
          preventDefault: () => {
            cancellation.prevented = true;
            event.preventDefault();
          },
        });

        if (cancellation.prevented) {
          return;
        }

        const lessonId = LESSON_PATH.exec(props.href)?.groups?.lessonId;

        if (!lessonId || lessonWritten) {
          return;
        }

        event.preventDefault();

        if (opening.current || pending) {
          return;
        }

        opening.current = true;
        setRequesting(true);
        void openLesson(lessonId);
      }}
    >
      {children}
      <LinkPendingMark />
    </Link>
  );
}
