"use client";

import { type LearnLinkComponentProps } from "@zoonk/learn/learn-context";
import { LinkPendingMark } from "@zoonk/learner-web/components/learn/link-pending-mark";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { cn } from "@zoonk/ui/lib/utils";
import { usePrefetchTurn } from "./prefetch-turns";

/** What the learn kit's links open pages with: a plain link, since a lesson here opens from what a company gave. */
export function TeamsLink({
  busy = false,
  children,
  className,
  lessonWritten: _lessonWritten,
  prefetch = true,
  ...props
}: LearnLinkComponentProps) {
  const isMyTurn = usePrefetchTurn(props.href, { isHere: props["aria-current"] === "page" });

  return (
    <Link
      {...props}
      aria-busy={busy || undefined}
      className={cn("group/busy", className, "aria-busy:cursor-progress")}
      prefetch={prefetch === true && !isMyTurn ? "auto" : prefetch}
    >
      {children}
      <LinkPendingMark />
    </Link>
  );
}
