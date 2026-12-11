"use client";

import { type ComponentProps } from "react";

/** A link that stays put. A router's own props (a learn screen's link sends them) never reach the DOM. */
export function PreviewLink({
  busy: _busy,
  children,
  href,
  lessonWritten: _lessonWritten,
  onClick,
  onNavigate: _onNavigate,
  prefetch: _prefetch,
  scroll: _scroll,
  ...props
}: Omit<ComponentProps<"a">, "onNavigate"> & {
  busy?: boolean;
  lessonWritten?: boolean;
  onNavigate?: unknown;
  prefetch?: boolean | "auto";
  scroll?: boolean;
}) {
  return (
    <a
      {...props}
      href={href}
      // oxlint-disable-next-line zoonk/held-press-control -- The client-rendered preview keeps link semantics while suppressing navigation.
      onClick={(event) => {
        onClick?.(event);
        event.preventDefault();
      }}
    >
      {children}
    </a>
  );
}
