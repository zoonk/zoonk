"use client";

import { UnfoldVerticalIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";

/** Lines of a file that a screen isn't about, where they are, folded until someone opens them. */
export function CodeFold({ children, count }: { children: React.ReactNode; count: number }) {
  const t = useExtracted();
  const [isOpen, setIsOpen] = useState(false);

  if (isOpen) {
    return children;
  }

  return (
    <button
      className="press text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 sticky left-0 col-span-full my-0.5 flex w-fit items-center gap-2 rounded-md py-1 pe-2 font-sans text-sm outline-none focus-visible:ring-3"
      data-slot="code-fold"
      onClick={() => setIsOpen(true)}
      type="button"
    >
      <UnfoldVerticalIcon aria-hidden="true" className="size-4" />
      {t({
        description:
          "Opens the lines of a file that a step isn't about, where they are. {count} is how many.",
        message: "{count, plural, one {# line} other {# lines}}",
        values: { count },
      })}
    </button>
  );
}
