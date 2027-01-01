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

/** With everything marked, the file's own button copies the same. */
function listCopies(lines: readonly string[], marked: readonly LineRange[]) {
  const isWhole = marked.some(({ from, to }) => from === 1 && to === lines.length);

  return new Map(
    isWhole
      ? []
      : marked.map(({ from, to }) => [
          from,
          <CopyCode
            className="size-6"
            code={lines.slice(from - 1, to).join("\n")}
            isPart
            key={from}
          />,
        ]),
  );
}

/**
 * A file whole, with the lines a screen isn't about folded until someone opens them. Its lines wrap
 * in a wide block too, since a screen is read and nothing on it runs off the edge.
 */
export function FoldedListing(
  props: Omit<React.ComponentProps<typeof CodeListing>, "asides" | "folds" | "marked" | "wraps"> & {
    marked: readonly LineRange[];
  },
) {
  const { code, marked } = props;
  const [opened, setOpened] = useState<readonly number[]>([]);
  const lines = code.split("\n");

  const folds = listFolds({ count: lines.length, marked }).filter(
    ({ from }) => !opened.includes(from),
  );

  return (
    <CodeListing
      {...props}
      asides={listCopies(lines, marked)}
      wraps
      folds={folds.map(({ from, to }) => ({
        from,
        row: <FoldRow count={to - from + 1} onOpen={() => setOpened([...opened, from])} />,
        to,
      }))}
    />
  );
}
