"use client";

import { revealFocused } from "@zoonk/ui/lib/scroll-overflow";
import "./subject-chips.css";

export function SubjectChips({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- It only scrolls to the link that took focus.
    <nav aria-label={label} className="st-subjects" onFocus={revealFocused}>
      {children}
    </nav>
  );
}
