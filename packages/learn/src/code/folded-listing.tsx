"use client";

import { UnfoldVerticalIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { listFolds } from "./code-folds";
import { CodeListing } from "./code-listing";

/** A file whole, with the lines a screen isn't about folded until someone opens them. */
export function FoldedListing(
  props: Omit<React.ComponentProps<typeof CodeListing>, "folds" | "marked"> &
    Required<Pick<React.ComponentProps<typeof CodeListing>, "marked">>,
) {
  const t = useExtracted();
  const { code, marked } = props;
  const [opened, setOpened] = useState<readonly number[]>([]);

  const folds = listFolds({ count: code.split("\n").length, marked }).filter(
    ({ from }) => !opened.includes(from),
  );

  return (
    <CodeListing
      {...props}
      folds={folds.map(({ from, to }) => ({
        from,
        row: (
          <button
            className="press text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 sticky left-0 col-span-full my-0.5 flex w-fit items-center gap-2 rounded-md py-1 pe-2 font-sans text-sm outline-none focus-visible:ring-3"
            data-slot="code-fold"
            onClick={() => setOpened([...opened, from])}
            type="button"
          >
            <UnfoldVerticalIcon aria-hidden="true" className="size-4" />
            {t({
              description:
                "Opens the lines of a file that a step isn't about, where they are. {count} is how many.",
              message: "{count, plural, one {# line} other {# lines}}",
              values: { count: to - from + 1 },
            })}
          </button>
        ),
        to,
      }))}
    />
  );
}
