import { type LineRange } from "@zoonk/utils/code-fence";
import { listFolds } from "./code-folds";
import { CodeListing } from "./code-listing";
import { CopyCode } from "./copy-code";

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
      folds={listFolds({ count: code.split("\n").length, marked })}
      wraps
    />
  );
}
