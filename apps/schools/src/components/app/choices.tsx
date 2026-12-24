"use client";

import { useId } from "react";

/** A few choices as buttons under what they decide. */
export function Choices({ children, label }: { children: React.ReactNode; label: string }) {
  const id = useId();

  return (
    <div aria-labelledby={id} className="flex flex-col gap-2.5" role="group">
      <span className="text-sm font-medium" id={id}>
        {label}
      </span>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}
