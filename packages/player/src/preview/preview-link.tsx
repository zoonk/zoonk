"use client";

import { type ComponentProps } from "react";

/** What a router's link takes that an anchor doesn't, which a preview's link drops. */
type RouterOnlyProps = {
  busy?: boolean;
  lessonWritten?: boolean;
  onNavigate?: (event: { preventDefault: () => void }) => void;
  prefetch?: boolean | "auto";
  scroll?: boolean;
};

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
}: ComponentProps<"a"> & RouterOnlyProps) {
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
