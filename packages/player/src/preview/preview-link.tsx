"use client";

import { type ComponentProps } from "react";

export function PreviewLink({
  children,
  href,
  onClick,
  prefetch: _prefetch,
  ...props
}: ComponentProps<"a"> & { prefetch?: boolean | "auto" }) {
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
