"use client";

import { type LineRange } from "@zoonk/utils/code-fence";
import { UnfoldVerticalIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { listFolds } from "./code-folds";
import { CodeListing } from "./code-listing";
import { CopyCode } from "./copy-code";

function FoldRow({ count, onOpen }: { count: number; onOpen: () => void }) {
  const t = useExtracted();

  return (
    <button
      className="press text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 sticky left-0 col-span-full my-0.5 flex w-fit items-center gap-2 rounded-md py-1 pe-2 font-sans text-sm outline-none focus-visible:ring-3"
      data-slot="code-fold"
      onClick={onOpen}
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

/**
 * A file whole, with the lines a screen isn't about folded until someone opens them. Its lines wrap
 * in a wide block too, since a screen is read and nothing on it runs off the edge.
 */
export function FoldedListing({
  copied,
  ...props
}: Omit<React.ComponentProps<typeof CodeListing>, "asides" | "folds" | "marked" | "wraps"> & {
  /** The marked lines that have a button of their own. */
  copied: readonly { code: string; from: number }[];
  marked: readonly LineRange[];
}) {
  const { code, marked } = props;
  const [opened, setOpened] = useState<readonly number[]>([]);

  const folds = listFolds({ count: code.split("\n").length, marked }).filter(
    ({ from }) => !opened.includes(from),
  );

  const asides = new Map(
    copied.map((part) => [
      part.from,
      <CopyCode className="size-6" code={part.code} isPart key={part.from} />,
    ]),
  );

  return (
    <CodeListing
      {...props}
      asides={asides}
      wraps
      folds={folds.map(({ from, to }) => ({
        from,
        row: <FoldRow count={to - from + 1} onOpen={() => setOpened([...opened, from])} />,
        to,
      }))}
    />
  );
}
